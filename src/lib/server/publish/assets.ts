import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hashedAssetFilename } from "$lib/asset-hash";

/** Remote-only files that must never be deleted during publish cleanup. */
export const PRESERVED_REMOTE_FILES = new Set(["purchases.jsonl"]);

const STATIC_PUBLISH_FILES = ["index.html", "robots.txt", "purchase.php"] as const;

export interface PublishedAssets {
  styles: string;
  filters: string;
  purchase: string;
  purchasesIndicator: string;
}

const CACHE_BUSTED_ASSETS = [
  { key: "styles", basename: "styles", extension: ".css" },
  { key: "filters", basename: "filters", extension: ".js" },
  { key: "purchase", basename: "purchase", extension: ".js" },
  {
    key: "purchasesIndicator",
    basename: "purchases-indicator",
    extension: ".js",
  },
] as const;

function assetFilename(assetUrl: string): string {
  return assetUrl.replace(/^\.\//, "");
}

/** Filenames that the current build expects to upload. */
export function buildPublishKeepFilenames(assets: PublishedAssets): Set<string> {
  return new Set([
    ...STATIC_PUBLISH_FILES,
    assetFilename(assets.styles),
    assetFilename(assets.filters),
    assetFilename(assets.purchase),
    assetFilename(assets.purchasesIndicator),
  ]);
}

/** True for CSS/JS files not in the current publish set. */
export function isStalePublishedAsset(
  filename: string,
  keepFilenames: Set<string>,
): boolean {
  if (keepFilenames.has(filename) || PRESERVED_REMOTE_FILES.has(filename)) {
    return false;
  }

  return /\.(css|js)$/i.test(filename);
}

/** Remove CSS/JS assets from the output dir that are not in the current publish set. */
export function removeStalePublishedAssets(
  outputDir: string,
  keepFilenames: Set<string>,
): string[] {
  if (!existsSync(outputDir)) return [];

  const removed: string[] = [];

  for (const entry of readdirSync(outputDir)) {
    if (!isStalePublishedAsset(entry, keepFilenames)) continue;
    unlinkSync(join(outputDir, entry));
    removed.push(entry);
  }

  return removed;
}

/** Copy CSS/JS assets into the output dir with CRC32 cache-busted filenames. */
export function writeCacheBustedAssets(
  assetsDir: string,
  outputDir: string,
): PublishedAssets {
  const assetUrls: Partial<PublishedAssets> = {};

  for (const asset of CACHE_BUSTED_ASSETS) {
    const sourcePath = join(assetsDir, `${asset.basename}${asset.extension}`);
    const content = readFileSync(sourcePath);
    const filename = hashedAssetFilename(asset.basename, asset.extension, content);
    writeFileSync(join(outputDir, filename), content);
    assetUrls[asset.key] = `./${filename}`;
  }

  return assetUrls as PublishedAssets;
}
