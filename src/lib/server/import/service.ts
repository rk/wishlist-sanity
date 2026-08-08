import { crawlUrl } from "$lib/server/crawl";
import { bulkCreateItems, getWishlistBySlug } from "$lib/server/db";
import type { BulkImportResult, ImportItem } from "$lib/types";

export function isValidSource(value: unknown): value is ImportItem["source"] {
  return (
    value === "amazon" ||
    value === "shop" ||
    value === "etsy" ||
    value === "drivethrurpg"
  );
}

function parseImportItem(raw: unknown): ImportItem | null {
  if (!raw || typeof raw !== "object") return null;

  const item = raw as Record<string, unknown>;
  const title = typeof item.title === "string" ? item.title.trim() : "";
  if (!title) return null;

  const url =
    typeof item.url === "string" && item.url.trim() ? item.url.trim() : null;
  const howToBuy =
    typeof item.how_to_buy === "string" && item.how_to_buy.trim()
      ? item.how_to_buy.trim()
      : null;

  if (!url && !howToBuy) return null;

  const price =
    typeof item.price === "number" && Number.isFinite(item.price)
      ? item.price
      : null;

  const imageUrl =
    typeof item.image_url === "string" && item.image_url.trim()
      ? item.image_url.trim()
      : null;

  const externalId =
    typeof item.external_id === "string" && item.external_id.trim()
      ? item.external_id.trim()
      : null;

  const source = isValidSource(item.source) ? item.source : "amazon";

  return {
    title,
    url,
    how_to_buy: howToBuy,
    price,
    image_url: imageUrl,
    source,
    external_id: externalId,
  };
}

async function enrichItem(item: ImportItem): Promise<ImportItem> {
  if (!item.url || (item.price != null && item.image_url)) {
    return item;
  }

  try {
    const crawl = await crawlUrl(item.url);
    return {
      ...item,
      title: item.title || crawl.title || item.title,
      price: item.price ?? crawl.price,
      image_url: item.image_url ?? crawl.image_url,
    };
  } catch {
    return item;
  }
}

export async function importItemsToList(
  slug: string,
  rawItems: unknown[],
  source: ImportItem["source"],
): Promise<BulkImportResult & { list_slug: string }> {
  const list = getWishlistBySlug(slug);
  if (!list) {
    return {
      list_slug: slug,
      imported: 0,
      skipped: 0,
      errors: ["List not found"],
    };
  }

  const parsed: ImportItem[] = [];
  for (const raw of rawItems) {
    const item = parseImportItem(raw);
    if (item) {
      parsed.push({ ...item, source: item.source ?? source });
    }
  }

  if (parsed.length === 0) {
    return {
      list_slug: slug,
      imported: 0,
      skipped: 0,
      errors: ["No valid items in request"],
    };
  }

  const enriched = await Promise.all(parsed.map(enrichItem));
  const result = bulkCreateItems(list.id, enriched);

  return { list_slug: slug, ...result };
}
