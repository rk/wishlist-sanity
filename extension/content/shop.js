function parsePrice(text) {
  if (!text) return null;
  const match = text.replace(/,/g, "").match(/\$?\s*(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? value : null;
}

function productIdFromUrl(url) {
  const match = url.match(/\/products\/(\d+)/);
  return match?.[1] || null;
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
    source: "shop",
    external_id: external_id || null,
  };
}

function extractFromProductPage() {
  const url = location.href.split("?")[0];
  const title =
    document.querySelector("h1")?.textContent?.trim() ||
    document.querySelector("meta[property='og:title']")?.content?.trim();

  const priceText =
    document.querySelector("[class*='price']")?.textContent ||
    document.body.innerText.match(/\$[\d,.]+/)?.[0];

  const image =
    document.querySelector("meta[property='og:image']")?.content ||
    document.querySelector("img[src*='shop.app']")?.src ||
    null;

  const item = normalizeItem({
    title,
    url,
    price: parsePrice(priceText),
    image_url: image,
    external_id: productIdFromUrl(url),
  });

  return item ? [item] : [];
}

function normalizeProductUrl(url) {
  try {
    return new URL(url, location.origin).toString().split("?")[0];
  } catch {
    return null;
  }
}

function itemFromLink(link, linkText = "") {
  const url = normalizeProductUrl(link.href);
  if (!url) return null;

  const card =
    link.closest("article") ||
    link.closest("[class*='product']") ||
    link.closest("li") ||
    link.parentElement?.parentElement;

  const title =
    linkText?.trim() ||
    link.textContent?.trim() ||
    card?.querySelector("h2, h3, h4")?.textContent?.trim() ||
    card?.querySelector("img")?.alt?.trim();

  return normalizeItem({
    title,
    url,
    price: parsePrice(card?.textContent || ""),
    image_url: card?.querySelector("img")?.src || null,
    external_id: productIdFromUrl(url),
  });
}

function extractItemForUrl(linkUrl, linkText = "") {
  const url = normalizeProductUrl(linkUrl);
  if (!url || !url.includes("/products/")) return [];

  for (const link of document.querySelectorAll('a[href*="/products/"]')) {
    if (normalizeProductUrl(link.href) !== url) continue;
    const item = itemFromLink(link, linkText);
    if (item) return [item];
  }

  if (normalizeProductUrl(location.href) === url) {
    return extractFromProductPage();
  }

  const item = normalizeItem({
    title: linkText?.trim() || url,
    url,
    price: null,
    image_url: null,
    external_id: productIdFromUrl(url),
  });

  return item ? [item] : [];
}

function extractTarget(linkUrl, linkText = "") {
  if (linkUrl) {
    const items = extractItemForUrl(linkUrl, linkText);
    if (items.length) {
      return { source: "shop", items };
    }
  }

  if (detectPageType() === "product") {
    return { source: "shop", items: extractFromProductPage() };
  }

  return { source: "shop", items: [] };
}

function extractFromListingPage() {
  const items = [];
  const seen = new Set();

  for (const link of document.querySelectorAll('a[href*="/products/"]')) {
    const href = link.getAttribute("href");
    if (!href) continue;

    const url = normalizeProductUrl(href);
    if (!url || seen.has(url)) continue;

    const item = itemFromLink(link);
    if (!item) continue;
    seen.add(url);
    items.push(item);
  }

  return items;
}

function detectPageType() {
  if (location.pathname.includes("/products/")) return "product";
  if (
    location.pathname.includes("/saved") ||
    location.pathname.includes("/account") ||
    location.pathname.includes("/collections/")
  ) {
    return "listing";
  }
  return "listing";
}

async function extractItems() {
  const pageType = detectPageType();
  const items =
    pageType === "product" ? extractFromProductPage() : extractFromListingPage();

  return { source: "shop", pageType, items };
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
