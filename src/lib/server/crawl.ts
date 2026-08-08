import { isAmazonUrl, parseAmazonHtml } from "$lib/server/amazon-crawl";
import { parsePrice, priceToTier } from "$lib/server/pricing";
import type { CrawlResult } from "$lib/types";

const USER_AGENT =
  "WishlistSanity/1.0 (+https://github.com/wishlist-sanity; local wishlist crawler)";

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(
      /&#x([0-9a-f]+);/gi,
      (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(
      /&#(\d+);/g,
      (_, num) => String.fromCharCode(Number.parseInt(num, 10)),
    );
}

function firstMatch(html: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return decodeHtml(match[1].trim());
    }
  }

  return null;
}

function extractMeta(html: string, key: string): string | null {
  return firstMatch(html, [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
      "i",
    ),
  ]);
}

function extractJsonLdPrice(html: string): number | null {
  const scripts = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );

  for (const script of scripts) {
    try {
      const parsed = JSON.parse(script[1]) as unknown;
      const price = findPriceInJsonLd(parsed);
      if (price != null) return price;
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }

  return null;
}

function findPriceInJsonLd(value: unknown): number | null {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const price = findPriceInJsonLd(entry);
      if (price != null) return price;
    }
    return null;
  }

  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (record["@type"] === "Offer" || record.offer) {
    const offer = (record.offer ?? record) as Record<string, unknown>;
    const price = parsePrice(String(offer.price ?? offer.lowPrice ?? ""));
    if (price != null) return price;
  }

  if (record["@type"] === "Product" || record.product) {
    const product = (record.product ?? record) as Record<string, unknown>;
    const offers = product.offers;
    const price = findPriceInJsonLd(offers ?? product);
    if (price != null) return price;
  }

  for (const nested of Object.values(record)) {
    const price = findPriceInJsonLd(nested);
    if (price != null) return price;
  }

  return null;
}

function extractPrice(html: string): number | null {
  const metaPrice = extractMeta(html, "og:price:amount") ??
    extractMeta(html, "product:price:amount") ??
    extractMeta(html, "twitter:data1");

  const parsedMeta = parsePrice(metaPrice);
  if (parsedMeta != null) {
    return parsedMeta;
  }

  return extractJsonLdPrice(html);
}

export async function crawlUrl(url: string): Promise<CrawlResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch URL (${response.status})`);
    }

    const html = await response.text();

    let title = extractMeta(html, "og:title") ??
      firstMatch(html, [/<title[^>]*>([^<]+)<\/title>/i]) ??
      null;
    const description = extractMeta(html, "og:description") ??
      extractMeta(html, "description");
    let image_url = extractMeta(html, "og:image");
    let price = extractPrice(html);

    if (isAmazonUrl(url)) {
      const amazon = parseAmazonHtml(html);
      title = amazon.title ?? title;
      image_url = amazon.image_url ?? image_url;
      price = amazon.price ?? price;
    }

    return {
      title,
      description,
      image_url,
      price,
      price_tier: priceToTier(price),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return new URL(withProtocol).toString();
}
