function parsePrice(text) {
  if (!text) return null;
  const match = text.replace(/,/g, "").match(/\$?\s*(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? value : null;
}

function metaContent(property) {
  return (
    document.querySelector(`meta[property="${property}"]`)?.content?.trim() ||
    document.querySelector(`meta[name="${property}"]`)?.content?.trim() ||
    null
  );
}

function readJsonLdProducts() {
  const products = [];

  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent);
      const nodes = Array.isArray(data) ? data : [data];

      for (const node of nodes) {
        if (node?.["@type"] === "Product") products.push(node);
        if (Array.isArray(node?.["@graph"])) {
          for (const graphNode of node["@graph"]) {
            if (graphNode?.["@type"] === "Product") products.push(graphNode);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }

  return products;
}

function listingIdFromUrl(url) {
  return url.match(/\/listing\/(\d+)/)?.[1] || null;
}

function normalizeListingUrl(url) {
  try {
    const parsed = new URL(url, location.origin);
    const match = parsed.pathname.match(/(\/listing\/\d+(?:\/[^/?#]+)?)/);
    if (!match) return null;
    return `${parsed.origin}${match[1]}`;
  } catch {
    return null;
  }
}

function normalizeItem({ title, url, price, image_url, external_id }) {
  const trimmedTitle = title?.trim();
  const trimmedUrl = url?.trim() || null;
  if (!trimmedTitle || !trimmedUrl) return null;

  return {
    title: trimmedTitle,
    url: trimmedUrl,
    how_to_buy: null,
    price: price ?? null,
    image_url: image_url?.trim() || null,
    source: "etsy",
    external_id: external_id || null,
  };
}

function imageFromJsonLd(product) {
  if (!product?.image) return null;
  if (typeof product.image === "string") return product.image;
  if (Array.isArray(product.image)) {
    const first = product.image[0];
    return typeof first === "string" ? first : first?.url || first?.contentUrl || null;
  }
  return product.image.url || product.image.contentUrl || null;
}

function priceFromJsonLd(product) {
  const offers = product?.offers;
  const offer = Array.isArray(offers) ? offers[0] : offers;
  if (!offer) return null;

  const raw = offer.price ?? offer.lowPrice ?? offer.highPrice;
  return raw != null ? parsePrice(String(raw)) : null;
}

function cleanEtsyTitle(title) {
  return title?.replace(/\s*[-|]\s*Etsy\s*$/i, "").trim() || title;
}

function extractFromProductPage() {
  const url = normalizeListingUrl(location.href);
  if (!url) return [];

  const jsonLd = readJsonLdProducts()[0];
  const title = cleanEtsyTitle(
    document.querySelector("h1[data-buy-box-listing-title]")?.textContent?.trim() ||
      jsonLd?.name?.trim() ||
      metaContent("og:title") ||
      document.querySelector("h1")?.textContent?.trim(),
  );

  let price = priceFromJsonLd(jsonLd);
  if (price == null) price = parsePrice(metaContent("product:price:amount"));
  if (price == null) {
    const buyBox =
      document.querySelector("[data-buy-box-region]") ||
      document.querySelector('[data-selector="buy-box-region"]');
    price = parsePrice(buyBox?.querySelector(".currency-value")?.textContent);
  }
  if (price == null) {
    price = parsePrice(document.querySelector(".currency-value")?.textContent);
  }

  const image =
    metaContent("og:image") ||
    imageFromJsonLd(jsonLd) ||
    document.querySelector("[data-listing-card-image] img")?.src ||
    document.querySelector(".image-carousel img")?.src ||
    null;

  const item = normalizeItem({
    title,
    url,
    price,
    image_url: image,
    external_id: listingIdFromUrl(url),
  });

  return item ? [item] : [];
}

function itemFromLink(link, linkText = "") {
  const url = normalizeListingUrl(link.href);
  if (!url) return null;

  const card =
    link.closest("[data-listing-id]") ||
    link.closest(".v2-listing-card") ||
    link.closest("li") ||
    link.closest("article") ||
    link.parentElement?.parentElement;

  const title =
    linkText?.trim() ||
    link.getAttribute("title")?.trim() ||
    link.textContent?.trim() ||
    card?.querySelector("h2, h3, h4")?.textContent?.trim() ||
    card?.querySelector("img")?.alt?.trim();

  return normalizeItem({
    title,
    url,
    price: parsePrice(card?.querySelector(".currency-value")?.textContent || card?.textContent),
    image_url:
      card?.querySelector("img[src*='etsystatic']")?.src ||
      card?.querySelector("img")?.src ||
      null,
    external_id: listingIdFromUrl(url) || card?.getAttribute("data-listing-id"),
  });
}

function extractItemForUrl(linkUrl, linkText = "") {
  const url = normalizeListingUrl(linkUrl);
  if (!url) return [];

  for (const link of document.querySelectorAll('a[href*="/listing/"]')) {
    if (normalizeListingUrl(link.href) !== url) continue;
    const item = itemFromLink(link, linkText);
    if (item) return [item];
  }

  if (normalizeListingUrl(location.href) === url) {
    return extractFromProductPage();
  }

  const item = normalizeItem({
    title: linkText?.trim() || url,
    url,
    price: null,
    image_url: null,
    external_id: listingIdFromUrl(url),
  });

  return item ? [item] : [];
}

function extractTarget(linkUrl, linkText = "") {
  if (linkUrl) {
    const items = extractItemForUrl(linkUrl, linkText);
    if (items.length) {
      return { source: "etsy", items };
    }
  }

  if (detectPageType() === "product") {
    return { source: "etsy", items: extractFromProductPage() };
  }

  return { source: "etsy", items: [] };
}

function extractFromListingPage() {
  const items = [];
  const seen = new Set();

  for (const link of document.querySelectorAll('a[href*="/listing/"]')) {
    const href = link.getAttribute("href");
    if (!href) continue;

    const url = normalizeListingUrl(href);
    if (!url || seen.has(url)) continue;

    const item = itemFromLink(link);
    if (!item) continue;
    seen.add(url);
    items.push(item);
  }

  return items;
}

function detectPageType() {
  if (/\/listing\/\d+/.test(location.pathname)) return "product";
  return "listing";
}

async function extractItems() {
  const pageType = detectPageType();
  const items =
    pageType === "product" ? extractFromProductPage() : extractFromListingPage();

  return { source: "etsy", pageType, items };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "extract") {
    extractItems()
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) =>
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Extract failed",
        }),
      );
    return true;
  }

  if (message.type === "extractTarget") {
    const result = extractTarget(message.linkUrl, message.linkText);
    if (!result.items.length) {
      sendResponse({
        ok: false,
        error: "Could not extract a product from this page or link.",
      });
      return true;
    }
    sendResponse({ ok: true, ...result });
    return true;
  }
});
