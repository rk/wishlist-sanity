import { parsePrice } from "$lib/server/pricing";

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

export function isAmazonUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return /(^|\.)amazon\.(com|co\.uk|ca|de|fr|co\.jp|it|es|com\.au|in|com\.mx|nl)$/i
      .test(hostname);
  } catch {
    return false;
  }
}

function extractAmazonTitle(html: string): string | null {
  const productTitle = firstMatch(html, [
    /id=["']productTitle["'][^>]*>([\s\S]*?)<\/span>/i,
  ])?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

  const metaTitle = firstMatch(html, [
    /<meta[^>]+name=["']title["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']title["']/i,
  ]);

  const raw = productTitle ??
    metaTitle ??
    firstMatch(html, [/<title[^>]*>([^<]+)<\/title>/i]);

  if (!raw) return null;

  return raw.replace(/^Amazon\.(?:com|[a-z.]+):\s*/i, "").trim() || null;
}

function extractAmazonImage(html: string): string | null {
  return firstMatch(html, [
    /"hiRes"\s*:\s*"(https:\/\/[^"]+\.(?:jpg|jpeg|png|webp))"/i,
    /id=["']landingImage["'][^>]+src=["']([^"']+)["']/i,
    /src=["']([^"']+)["'][^>]+id=["']landingImage["']/i,
    /"large"\s*:\s*"(https:\/\/[^"]+\.(?:jpg|jpeg|png|webp))"/i,
  ]);
}

function extractAmazonPrice(html: string): number | null {
  const corePriceBlock = html.match(
    /id=["']corePrice_feature_div["'][\s\S]*?(?=<div id=["'][a-zA-Z][^"']*_feature_div["']|<\/form>)/i,
  )?.[0];

  if (corePriceBlock) {
    const offscreen = corePriceBlock.match(
      /class=["']a-offscreen["'][^>]*>\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    const parsed = parsePrice(offscreen?.[1] ?? null);
    if (parsed != null) return parsed;
  }

  const apexPrice = firstMatch(html, [
    /"priceToPay"\s*:\s*\{[\s\S]*?"amount"\s*:\s*([\d.]+)/i,
    /"buyingPrice"\s*:\s*\{[\s\S]*?"amount"\s*:\s*([\d.]+)/i,
    /"displayPrice"\s*:\s*"([^"]+)"/i,
  ]);
  const parsedApex = parsePrice(apexPrice);
  if (parsedApex != null) return parsedApex;

  const firstOffscreen = html.match(
    /id=["'](?:corePrice|apex)[^"']*["'][\s\S]{0,2500}?class=["']a-offscreen["'][^>]*>\s*\$?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  return parsePrice(firstOffscreen?.[1] ?? null);
}

export function parseAmazonHtml(html: string): {
  title: string | null;
  image_url: string | null;
  price: number | null;
} {
  return {
    title: extractAmazonTitle(html),
    image_url: extractAmazonImage(html),
    price: extractAmazonPrice(html),
  };
}
