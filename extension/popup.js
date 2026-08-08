const listSelect = document.getElementById("list-select");
const importBtn = document.getElementById("import-btn");
const itemCount = document.getElementById("item-count");
const pageInfo = document.getElementById("page-info");
const statusEl = document.getElementById("status");
const optionsLink = document.getElementById("options-link");

let extracted = { source: "amazon", pageType: "unknown", items: [] };

function isAmazonWishlistUrl(url) {
  if (!url) return false;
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

async function extractFromTab(tab, { scroll = false } = {}) {
  if (!tab?.id) {
    throw new Error("No active tab");
  }

  const response = await chrome.tabs.sendMessage(tab.id, {
    type: "extract",
    scroll,
  });

  if (!response?.ok) {
    throw new Error(response?.error || "Content script unavailable. Reload the page.");
  }

  return {
    source: response.source,
    pageType: response.pageType,
    items: response.items || [],
  };
}

function showStatus(message, type = "ok") {
  statusEl.hidden = false;
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, resolve);
  });
}

async function refreshContextMenus() {
  await sendMessage({ type: "refreshContextMenus" });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function loadLists() {
  const response = await sendMessage({ type: "fetchLists" });
  if (!response?.ok) {
    throw new Error(response?.error || "Could not load lists");
  }

  const stored = await chrome.storage.local.get(["lastListSlug"]);
  listSelect.innerHTML = "";

  if (response.lists.length === 0) {
    listSelect.disabled = true;
    listSelect.innerHTML = '<option value="">Create a list in Wishlist Sanity first</option>';
    return;
  }

  for (const list of response.lists) {
    const option = document.createElement("option");
    option.value = list.slug;
    option.textContent = list.name;
    listSelect.appendChild(option);
  }

  listSelect.disabled = false;
  if (stored.lastListSlug) {
    listSelect.value = stored.lastListSlug;
  }
}

async function scanPage(tab) {
  if (!tab?.id) {
    pageInfo.textContent = "No active tab";
    return;
  }

  const isSupported =
    tab.url?.includes("amazon.") ||
    tab.url?.includes("shop.app") ||
    tab.url?.includes("etsy.com") ||
    tab.url?.includes("drivethrurpg.com");

  if (!isSupported) {
    pageInfo.textContent =
      "Open an Amazon wishlist, Shop.app, Etsy, or DriveThruRPG page";
    itemCount.textContent = "0 items found";
    importBtn.disabled = true;
    return;
  }

  const scroll = isAmazonWishlistUrl(tab.url);

  try {
    extracted = await extractFromTab(tab, { scroll });
  } catch (error) {
    pageInfo.textContent = "Could not read this page";
    showStatus(error instanceof Error ? error.message : "Extract failed", "error");
    importBtn.disabled = true;
    return;
  }

  pageInfo.textContent =
    extracted.pageType === "wishlist"
      ? "Amazon wishlist"
      : extracted.pageType === "product"
        ? "Single product page"
        : extracted.source === "shop"
          ? "Shop.app page"
          : extracted.source === "etsy"
            ? "Etsy page"
            : extracted.source === "drivethrurpg"
              ? "DriveThruRPG page"
              : "Supported page";

  itemCount.textContent = `${extracted.items.length} item${extracted.items.length === 1 ? "" : "s"} found`;
  importBtn.disabled = extracted.items.length === 0 || listSelect.disabled || !listSelect.value;
  importBtn.textContent = listSelect.selectedOptions[0]
    ? `Import to ${listSelect.selectedOptions[0].textContent}`
    : "Import to list";
}

async function init() {
  optionsLink.addEventListener("click", (event) => {
    event.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  listSelect.addEventListener("change", async () => {
    await chrome.storage.local.set({ lastListSlug: listSelect.value });
    importBtn.disabled = extracted.items.length === 0 || !listSelect.value;
    importBtn.textContent = listSelect.selectedOptions[0]
      ? `Import to ${listSelect.selectedOptions[0].textContent}`
      : "Import to list";
  });

  importBtn.addEventListener("click", async () => {
    const slug = listSelect.value;
    if (!slug) return;

    importBtn.disabled = true;
    showStatus("Importing…", "ok");

    try {
      const tab = await getActiveTab();
      if (isAmazonWishlistUrl(tab.url)) {
        showStatus("Loading all wishlist items…", "ok");
        extracted = await extractFromTab(tab, { scroll: true });
        itemCount.textContent = `${extracted.items.length} item${extracted.items.length === 1 ? "" : "s"} found`;
      }

      if (extracted.items.length === 0) {
        showStatus("No items found on this page.", "error");
        importBtn.disabled = false;
        return;
      }

      const response = await sendMessage({
        type: "importItems",
        slug,
        items: extracted.items,
        source: extracted.source,
      });

      if (!response?.ok) {
        showStatus(response?.error || "Import failed", "error");
        importBtn.disabled = false;
        return;
      }

      const { imported, skipped, errors } = response.result;
      const errorNote = errors?.length ? ` ${errors.length} warning(s).` : "";
      showStatus(`Imported ${imported}, skipped ${skipped} duplicate(s).${errorNote}`, "ok");
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Import failed", "error");
    }

    importBtn.disabled = false;
  });

  try {
    await refreshContextMenus();
    await loadLists();
    const tab = await getActiveTab();
    await scanPage(tab);
  } catch (error) {
    showStatus(
      error instanceof Error ? error.message : "Failed to connect to Wishlist Sanity",
      "error",
    );
    importBtn.disabled = true;
  }
}

init();
