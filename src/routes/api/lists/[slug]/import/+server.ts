import {
  assertExtensionAccess,
  jsonResponse,
  optionsResponse,
} from "$lib/server/import/cors";
import { importItemsToList, isValidSource } from "$lib/server/import/service";
import type { ImportItem } from "$lib/types";

export function OPTIONS({ request }: { request: Request }) {
  return optionsResponse(request);
}

export async function POST({
  request,
  params,
}: {
  request: Request;
  params: { slug: string };
}) {
  const denied = assertExtensionAccess(request);
  if (denied) return denied;

  let body: { items?: unknown[]; source?: ImportItem["source"] };
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { error: "Invalid JSON body" }, 400);
  }

  const items = Array.isArray(body.items) ? body.items : [];
  const source = isValidSource(body.source) ? body.source : "amazon";

  const result = await importItemsToList(params.slug, items, source);
  if (result.errors.includes("List not found")) {
    return jsonResponse(request, result, 404);
  }

  return jsonResponse(request, result);
}
