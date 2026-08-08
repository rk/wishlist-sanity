import { priceToTier } from "$lib/pricing";
import type { CrawlResult, PriceTier } from "$lib/types";

function isBlank(value: string | null | undefined): boolean {
  return value == null || value.trim() === "";
}

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export interface RefreshMergeExisting {
  title: string;
  description: string | null;
  image_url: string | null;
  price: number | null;
  price_tier: PriceTier | null;
}

export interface RefreshMergeResult {
  title: string;
  description: string | null;
  image_url: string | null;
  price: number | null;
  price_tier: PriceTier | null;
}

/**
 * Merge a crawl into an existing item for refresh.
 * Keeps custom title/description; always updates price when crawl provides one;
 * only replaces image when crawl returns a non-empty URL.
 */
export function mergeRefreshFromCrawl(
  existing: RefreshMergeExisting,
  crawl: CrawlResult,
): RefreshMergeResult {
  const title = isBlank(existing.title)
    ? crawl.title ?? existing.title
    : existing.title;
  const description = isBlank(existing.description)
    ? crawl.description ?? existing.description
    : existing.description;
  const crawledImage = nonEmpty(crawl.image_url);
  const image_url = crawledImage ?? existing.image_url;
  const price = crawl.price ?? existing.price;
  const price_tier = crawl.price != null
    ? priceToTier(crawl.price)
    : existing.price_tier;

  return {
    title,
    description,
    image_url,
    price,
    price_tier,
  };
}
