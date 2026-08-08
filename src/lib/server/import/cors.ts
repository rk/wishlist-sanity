import { getEnv } from "$lib/server/env";

export function getExtensionOrigin(): string | null {
  const extensionId = getEnv("IMPORT_EXTENSION_ID");
  if (!extensionId) return null;
  return `chrome-extension://${extensionId}`;
}

export function corsHeaders(request: Request): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  });

  const origin = request.headers.get("Origin");
  const allowed = getExtensionOrigin();

  if (origin?.startsWith("chrome-extension://")) {
    if (!allowed || origin === allowed) {
      headers.set("Access-Control-Allow-Origin", origin);
    }
  }

  return headers;
}

export function isAuthorized(request: Request): boolean {
  const token = getEnv("IMPORT_API_TOKEN");
  if (!token) return true;

  const auth = request.headers.get("Authorization");
  return auth === `Bearer ${token}`;
}

export function jsonResponse(
  request: Request,
  body: unknown,
  status = 200,
): Response {
  const headers = corsHeaders(request);
  headers.set("Content-Type", "application/json");
  return Response.json(body, { status, headers });
}

export function optionsResponse(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function unauthorizedResponse(request: Request): Response {
  return jsonResponse(request, { error: "Unauthorized" }, 401);
}

export function forbiddenOriginResponse(request: Request): Response {
  return jsonResponse(
    request,
    {
      error:
        "Origin not allowed. Set IMPORT_EXTENSION_ID in .env to your Brave extension ID.",
    },
    403,
  );
}

export function assertExtensionAccess(request: Request): Response | null {
  const origin = request.headers.get("Origin");
  const allowed = getExtensionOrigin();

  if (
    origin?.startsWith("chrome-extension://") &&
    allowed &&
    origin !== allowed
  ) {
    return forbiddenOriginResponse(request);
  }

  if (!isAuthorized(request)) {
    return unauthorizedResponse(request);
  }

  return null;
}
