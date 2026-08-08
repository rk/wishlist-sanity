function parsePrice(text) {
  if (!text) return null;
  const match = text.replace(/,/g, "").match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? value : null;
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
    source: "amazon",
    external_id: external_id || null,
  };
}

function isWishlistPage(url = location.href) {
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

function asinFromRow(row, productUrl) {
  const fromUrl = productUrl?.match(/\/dp\/([A-Z0-9]{10})/)?.[1];
  if (fromUrl) return fromUrl;

  const params = row.getAttribute("data-reposition-action-params");
  if (params) {
    try {
      const parsed = JSON.parse(params);
      const match = parsed.itemExternalId?.match(/ASIN:([A-Z0-9]{10})/);
      if (match) return match[1];
    } catch {
      // Ignore malformed Amazon JSON blobs.
    }
  }

  return row.getAttribute("data-itemid") || null;
}

function priceFromRow(row) {
  const dataPrice = row.getAttribute("data-price");
  if (dataPrice) {
    const value = Number.parseFloat(dataPrice);
    if (Number.isFinite(value)) return value;
  }

  const priceText =
    row.querySelector(".a-price .a-offscreen")?.textContent ||
    row.querySelector(".a-price-whole")?.textContent;

  return parsePrice(priceText);
}

function wishlistRows() {
  const rows = new Set();
  for (const row of document.querySelectorAll(".g-item-sortable")) {
    rows.add(row);
  }
  for (const row of document.querySelectorAll("li[data-itemid][data-reposition-action-params]")) {
    rows.add(row);
  }
  return [...rows];
}

async function scrollWishlistToEnd() {
  const marker = document.getElementById("endOfListMarker");
  if (marker) return;

  let previous = -1;
  let unchanged = 0;

  while (unchanged < 3) {
    const items = wishlistRows();
    if (items.length === previous) {
      unchanged += 1;
    } else {
      unchanged = 0;
      previous = items.length;
    }

    const last = items[items.length - 1];
    if (last) last.scrollIntoView({ behavior: "instant", block: "end" });
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
}

function normalizeProductUrl(url) {
  try {
    return new URL(url, location.origin).toString().split("?")[0];
  } catch {
    return null;
  }
}

function itemFromRow(row, link) {
  const url = normalizeProductUrl(link.href);
  if (!url) return null;

  const title =
    link.textContent?.trim() ||
    row.querySelector(".a-truncate-full")?.textContent?.trim() ||
    row.querySelector("img")?.alt?.trim();

  return normalizeItem({
    title,
    url,
    price: priceFromRow(row),
    image_url: row.querySelector("img")?.src || null,
    external_id: asinFromRow(row, url),
  });
}

function extractItemForUrl(linkUrl, linkText = "") {
  const url = normalizeProductUrl(linkUrl);
  if (!url) return [];

  for (const row of wishlistRows()) {
    for (const link of row.querySelectorAll("a[href]")) {
      if (normalizeProductUrl(link.href) !== url) continue;
      const item = itemFromRow(row, link);
      if (item) return [item];
    }
  }

  if (normalizeProductUrl(location.href) === url) {
    return extractSingleProduct();
  }

  if (url.includes("/dp/") || url.includes("/gp/product/")) {
    const anchor = [...document.querySelectorAll("a[href]")].find(
      (candidate) => normalizeProductUrl(candidate.href) === url,
    );
    const title =
      linkText?.trim() ||
      anchor?.textContent?.trim() ||
      document.title.replace(/^Amazon\.com:\s*/, "").trim();
    const item = normalizeItem({
      title,
      url,
      price: null,
      image_url: anchor?.querySelector("img")?.src || null,
      external_id: url.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || null,
    });
    return item ? [item] : [];
  }

  return [];
}

function extractTarget(linkUrl, linkText = "") {
  if (linkUrl) {
    const items = extractItemForUrl(linkUrl, linkText);
    if (items.length) {
      return { source: "amazon", items };
    }
  }

  if (detectPageType() === "product") {
    return { source: "amazon", items: extractSingleProduct() };
  }

  if (isWishlistPage() && !linkUrl) {
    return {
      source: "amazon",
      items: [],
      error: "Right-click a product link to save one item.",
    };
  }

  return { source: "amazon", items: [] };
}

function extractWishlistItems() {
  const items = [];
  const seen = new Set();

  for (const row of wishlistRows()) {
    const link =
      row.querySelector("a[href*='/dp/']") ||
      row.querySelector("a[href*='/gp/product/']") ||
      row.querySelector("h3 a") ||
      row.querySelector("a.a-link-normal");

    if (!link?.href) continue;

    const url = normalizeProductUrl(link.href);
    if (!url || seen.has(url)) continue;
    seen.add(url);

    const item = itemFromRow(row, link);
    if (item) items.push(item);
  }

  return items;
}

function extractSingleProduct() {
  const url = location.href.split("?")[0];
  const title =
    document.querySelector("#productTitle")?.textContent?.trim() ||
    document.querySelector("meta[property='og:title']")?.content?.trim();

  const priceText =
    document.querySelector("#corePrice_feature_div .a-offscreen")?.textContent ||
    document.querySelector(".a-price .a-offscreen")?.textContent;

  const image =
    document.querySelector("#landingImage")?.src ||
    document.querySelector("meta[property='og:image']")?.content ||
    null;

  const asin = url.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || null;
  const item = normalizeItem({
    title,
    url,
    price: parsePrice(priceText),
    image_url: image,
    external_id: asin,
  });

  return item ? [item] : [];
}

function detectPageType() {
  if (isWishlistPage()) return "wishlist";
  if (location.pathname.includes("/dp/") || location.pathname.includes("/gp/product/")) {
    return "product";
  }
  return "unknown";
}

async function extractItems(options = {}) {
  const pageType = detectPageType();

  if (pageType === "wishlist") {
    if (options.scroll) await scrollWishlistToEnd();
    return { source: "amazon", pageType, items: extractWishlistItems() };
  }

  if (pageType === "product") {
    return { source: "amazon", pageType, items: extractSingleProduct() };
  }

  return { source: "amazon", pageType, items: [] };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "extract") {
    extractItems({ scroll: Boolean(message.scroll) })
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
    if (result.error) {
      sendResponse({ ok: false, error: result.error });
      return true;
    }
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
