function blobToBase64(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        resolve(null);
        return;
      }
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function canvasToBase64(img: HTMLImageElement): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.drawImage(img, 0, 0);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  const commaIndex = dataUrl.indexOf(",");
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : null;
}

async function fetchImageUrlAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }
    return blobToBase64(await response.blob());
  } catch {
    return null;
  }
}

/** Prefer pixels from an already-loaded preview; fall back to a browser fetch (cache-friendly). */
export async function imageElementToBase64(
  img: HTMLImageElement | null,
  imageUrl: string,
): Promise<string | null> {
  if (img?.complete && img.naturalWidth > 0) {
    try {
      const fromCanvas = canvasToBase64(img);
      if (fromCanvas) {
        return fromCanvas;
      }
    } catch {
      // Cross-origin images taint the canvas; fall back to fetch below.
    }
  }

  return fetchImageUrlAsBase64(imageUrl);
}
