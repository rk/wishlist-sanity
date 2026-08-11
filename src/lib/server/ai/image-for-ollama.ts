const DATA_URI_PATTERN = /^data:[^;]+;base64,(.+)$/i;

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

export function parseDataUriBase64(imageUrl: string): string | null {
  const match = imageUrl.trim().match(DATA_URI_PATTERN);
  return match?.[1] ?? null;
}

/** Fetch a remote image URL and return raw base64 for Ollama (no data: prefix). */
export async function fetchImageAsBase64(imageUrl: string): Promise<string | null> {
  const trimmed = imageUrl.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return null;
  }

  try {
    const response = await fetch(trimmed, {
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: "image/*",
      },
    });

    if (!response.ok) {
      return null;
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0) {
      return null;
    }

    return bytesToBase64(new Uint8Array(buffer));
  } catch {
    return null;
  }
}

/** Prepare an item image URL for Ollama vision input. */
export async function imageUrlForOllama(imageUrl: string): Promise<string | null> {
  const trimmed = imageUrl.trim();
  if (!trimmed) {
    return null;
  }

  const dataUri = parseDataUriBase64(trimmed);
  if (dataUri) {
    return dataUri;
  }

  return fetchImageAsBase64(trimmed);
}
