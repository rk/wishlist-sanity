import { existsSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { buildStaticSite } from "$lib/server/publish/build";

const SITE_DIR = join(process.cwd(), "dist", "site");
const LOCAL_PURCHASES = join(process.cwd(), "data", "purchases.remote.jsonl");

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".jsonl": "text/plain; charset=utf-8",
};

const PREVIEW_BASE = "/preview";

function rewritePreviewHtml(html: string): string {
  return html
    .replaceAll('href="./', `href="${PREVIEW_BASE}/`)
    .replaceAll('src="./', `src="${PREVIEW_BASE}/`);
}

export async function servePreviewAsset(relativePath: string): Promise<Response> {
  await buildStaticSite();

  const safePath = relativePath.replace(/^\/+/, "") || "index.html";
  if (safePath.includes("..")) {
    return new Response("Not found", { status: 404 });
  }

  if (safePath === "purchases.jsonl" && existsSync(LOCAL_PURCHASES)) {
    return new Response(readFileSync(LOCAL_PURCHASES), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  const filePath = join(SITE_DIR, safePath);
  const normalized = normalize(filePath);
  if (!normalized.startsWith(normalize(SITE_DIR))) {
    return new Response("Not found", { status: 404 });
  }

  if (!existsSync(normalized)) {
    return new Response("Not found", { status: 404 });
  }

  const extension = safePath.slice(safePath.lastIndexOf("."));
  const contentType = CONTENT_TYPES[extension] ?? "application/octet-stream";
  let body = readFileSync(normalized);

  if (extension === ".html") {
    body = Buffer.from(rewritePreviewHtml(body.toString("utf8")), "utf8");
  }

  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
