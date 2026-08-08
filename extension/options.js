const apiBaseUrl = document.getElementById("apiBaseUrl");
const apiToken = document.getElementById("apiToken");
const saved = document.getElementById("saved");

chrome.storage.sync.get(["apiBaseUrl", "apiToken"], (stored) => {
  apiBaseUrl.value = stored.apiBaseUrl || "http://localhost:5173";
  apiToken.value = stored.apiToken || "";
});

document.getElementById("save").addEventListener("click", () => {
  chrome.storage.sync.set(
    {
      apiBaseUrl: apiBaseUrl.value.trim() || "http://localhost:5173",
      apiToken: apiToken.value.trim(),
    },
    () => {
      saved.hidden = false;
      chrome.runtime.sendMessage({ type: "refreshContextMenus" });
      setTimeout(() => {
        saved.hidden = true;
      }, 2000);
    },
  );
});
