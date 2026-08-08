export const DOCUMENT_URL_PATTERNS = [
  "https://*.amazon.com/*",
  "https://*.amazon.co.uk/*",
  "https://*.amazon.ca/*",
  "https://*.amazon.de/*",
  "https://*.amazon.fr/*",
  "https://shop.app/*",
  "https://www.etsy.com/*",
  "https://*.drivethrurpg.com/*",
];

export function detectSource(url = "") {
  if (url.includes("shop.app")) return "shop";
  if (url.includes("etsy.com")) return "etsy";
  if (url.includes("drivethrurpg.com")) return "drivethrurpg";
  if (/amazon\.(com|co\.uk|ca|de|fr)\b/.test(url)) return "amazon";
  return "amazon";
}

export function isAmazonWishlistUrl(url) {
  try {
    const { pathname } = new URL(url);
    return (
      pathname.includes("/hz/wishlist/") ||
      pathname.includes("/gp/registry/wishlist/") ||
      pathname.includes("/registries/wishlist/") ||
      pathname.includes("/wishlist/ls/")
    );
  } catch {
    return false;
  }
}

export function normalizeUrl(url) {
  try {
    return new URL(url).toString().split("?")[0];
  } catch {
    return null;
  }
}

export function isSaveableProductUrl(url, source) {
  const normalized = normalizeUrl(url);
  if (!normalized) return false;
  if (source === "shop") return normalized.includes("/products/");
  if (source === "etsy") return /\/listing\/\d+/.test(normalized);
  if (source === "drivethrurpg") return /\/product\/\d+/.test(normalized);
  return normalized.includes("/dp/") || normalized.includes("/gp/product/");
}
