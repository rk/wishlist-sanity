const DEFAULT_API_BASE = "http://localhost:5173";

export async function getSettings() {
  const stored = await chrome.storage.sync.get(["apiBaseUrl", "apiToken"]);
  return {
    apiBaseUrl: stored.apiBaseUrl || DEFAULT_API_BASE,
    apiToken: stored.apiToken || "",
  };
}

function authHeaders(token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchLists() {
  const { apiBaseUrl, apiToken } = await getSettings();
  const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/api/lists`, {
    headers: authHeaders(apiToken),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Failed to load lists (${response.status})`);
  }

  const data = await response.json();
  return data.lists || [];
}

export async function importItems(slug, items, source) {
  const { apiBaseUrl, apiToken } = await getSettings();
  const response = await fetch(
    `${apiBaseUrl.replace(/\/$/, "")}/api/lists/${encodeURIComponent(slug)}/import`,
    {
      method: "POST",
      headers: authHeaders(apiToken),
      body: JSON.stringify({ items, source }),
    },
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.errors?.[0] || `Import failed (${response.status})`);
  }

  return data;
}
