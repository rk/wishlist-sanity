import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listPublishedItems, listWishlists } from "$lib/server/db";
import {
  buildPublishKeepFilenames,
  removeStalePublishedAssets,
  writeCacheBustedAssets,
} from "$lib/server/publish/assets";
import { renderWishlistPage } from "$lib/server/publish/site/render";

const OUTPUT_DIR = join(process.cwd(), "dist", "site");
const ASSETS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "site",
  "assets",
);

export async function buildStaticSite(): Promise<
  { outputDir: string; itemCount: number; keepFilenames: Set<string> }
> {
  const lists = listWishlists();
  const items = listPublishedItems();

  mkdirSync(OUTPUT_DIR, { recursive: true });

  const builtAt = new Date().toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const assets = writeCacheBustedAssets(ASSETS_DIR, OUTPUT_DIR);
  const keepFilenames = buildPublishKeepFilenames(assets);

  const html = await renderWishlistPage({
    lists,
    items,
    builtAt,
    assets,
  });
  writeFileSync(join(OUTPUT_DIR, "index.html"), html, "utf8");
  copyFileSync(join(ASSETS_DIR, "purchase.php"), join(OUTPUT_DIR, "purchase.php"));
  writeFileSync(
    join(OUTPUT_DIR, "robots.txt"),
    "User-agent: *\nDisallow: /\n",
    "utf8",
  );

  removeStalePublishedAssets(OUTPUT_DIR, keepFilenames);

  return { outputDir: OUTPUT_DIR, itemCount: items.length, keepFilenames };
}
