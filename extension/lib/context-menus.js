import { fetchLists, importItems } from "./api.js";
import {
  detectSource,
  DOCUMENT_URL_PATTERNS,
  isAmazonWishlistUrl,
  isSaveableProductUrl,
  normalizeUrl,
} from "./sites.js";

export const ROOT_ID = "wishlist-sanity-root";
export const RETRY_ID = "wishlist-sanity-retry";
export const LIST_PREFIX = "wishlist-sanity-list:";

let listNamesBySlug = new Map();

function listMenuId(slug) {
  return `${LIST_PREFIX}${slug}`;
}

function parseListSlug(menuItemId) {
  if (!menuItemId.startsWith(LIST_PREFIX)) return null;
  return menuItemId.slice(LIST_PREFIX.length);
}

async function showFeedback(ok, message) {
  await chrome.action.setBadgeBackgroundColor({
    color: ok ? "#0f5f55" : "#9b2c2c",
  });
  await chrome.action.setBadgeText({ text: ok ? "✓" : "!" });
  await chrome.action.setTitle({ title: message });

  setTimeout(async () => {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Import to Wishlist Sanity" });
  }, 3500);
}

function buildFallbackItem(url, title, source) {
  const normalized = normalizeUrl(url);
  if (!normalized || !isSaveableProductUrl(normalized, source)) {
    return null;
  }

  const trimmedTitle = title?.trim() || normalized;
  let externalId = null;
  if (source === "shop") {
    externalId = normalized.match(/\/products\/(\d+)/)?.[1] || null;
  } else if (source === "etsy") {
    externalId = normalized.match(/\/listing\/(\d+)/)?.[1] || null;
  } else if (source === "drivethrurpg") {
    externalId = normalized.match(/\/product\/(\d+)/)?.[1] || null;
  } else {
    externalId = normalized.match(/\/dp\/([A-Z0-9]{10})/)?.[1] || null;
  }

  return {
    title: trimmedTitle,
    url: normalized,
    how_to_buy: null,
    price: null,
    image_url: null,
    source,
    external_id: externalId,
  };
}

async function extractFromTab(tab, info) {
  const linkUrl = info.linkUrl || null;

  if (isAmazonWishlistUrl(tab.url) && !linkUrl) {
    throw new Error("Right-click a product link to save one item.");
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "extractTarget",
      linkUrl,
      linkText: info.linkText || info.selectionText || "",
    });

    if (response?.ok && response.items?.length) {
      return { items: response.items, source: response.source };
    }

    if (response?.error) {
      throw new Error(response.error);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("Right-click")) {
      throw error;
    }
    // Fall through to URL-based fallback when the content script is unavailable.
  }

  const targetUrl = linkUrl || tab.url;
  const source = detectSource(targetUrl);
  const item = buildFallbackItem(
    targetUrl,
    info.linkText || info.selectionText || tab.title || targetUrl,
    source,
  );

  if (!item) {
    throw new Error("Could not extract a product from this page or link.");
  }

  return { items: [item], source };
}

export async function rebuildContextMenus() {
  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({
    id: ROOT_ID,
    title: "Save to Wishlist",
    contexts: ["page", "link"],
    documentUrlPatterns: DOCUMENT_URL_PATTERNS,
  });

  try {
    const lists = await fetchLists();
    listNamesBySlug = new Map(lists.map((list) => [list.slug, list.name]));

    if (lists.length === 0) {
      chrome.contextMenus.create({
        id: "wishlist-sanity-empty",
        parentId: ROOT_ID,
        title: "No lists — create one in Wishlist Sanity",
        enabled: false,
        contexts: ["page", "link"],
      });
      return;
    }

    for (const list of lists) {
      chrome.contextMenus.create({
        id: listMenuId(list.slug),
        parentId: ROOT_ID,
        title: list.name,
        contexts: ["page", "link"],
      });
    }
  } catch {
    chrome.contextMenus.create({
      id: RETRY_ID,
      parentId: ROOT_ID,
      title: "Could not load lists — click to retry",
      contexts: ["page", "link"],
    });
  }
}

export function registerContextMenuHandlers() {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === RETRY_ID) {
      await rebuildContextMenus();
      return;
    }

    const slug = parseListSlug(info.menuItemId);
    if (!slug || !tab?.id) return;

    try {
      const { items, source } = await extractFromTab(tab, info);
      const result = await importItems(slug, items, source);
      const listTitle = listNamesBySlug.get(slug) || slug;

      if (result.imported > 0) {
        await showFeedback(
          true,
          `Saved to ${listTitle}${result.skipped ? " (duplicate skipped)" : ""}`,
        );
        return;
      }

      if (result.skipped > 0) {
        await showFeedback(true, `Already on ${listTitle}`);
        return;
      }

      await showFeedback(
        false,
        result.errors?.[0] || "Could not save item",
      );
    } catch (error) {
      await showFeedback(
        false,
        error instanceof Error ? error.message : "Save failed",
      );
    }
  });
}
