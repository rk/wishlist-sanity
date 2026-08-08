import { fetchLists, importItems } from "./lib/api.js";
import {
  rebuildContextMenus,
  registerContextMenuHandlers,
} from "./lib/context-menus.js";

registerContextMenuHandlers();

chrome.runtime.onInstalled.addListener(() => {
  rebuildContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  rebuildContextMenus();
});

rebuildContextMenus();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "fetchLists") {
        const lists = await fetchLists();
        sendResponse({ ok: true, lists });
        return;
      }

      if (message.type === "importItems") {
        const result = await importItems(
          message.slug,
          message.items,
          message.source,
        );
        sendResponse({ ok: true, result });
        return;
      }

      if (message.type === "refreshContextMenus") {
        await rebuildContextMenus();
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Request failed",
      });
    }
  })();

  return true;
});
