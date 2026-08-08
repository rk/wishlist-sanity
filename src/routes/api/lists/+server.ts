import { listWishlists } from "$lib/server/db";
import {
  assertExtensionAccess,
  jsonResponse,
  optionsResponse,
} from "$lib/server/import/cors";

export function OPTIONS({ request }: { request: Request }) {
  return optionsResponse(request);
}

export function GET({ request }: { request: Request }) {
  const denied = assertExtensionAccess(request);
  if (denied) return denied;

  const lists = listWishlists().map((list) => ({
    slug: list.slug,
    name: list.name,
  }));

  return jsonResponse(request, { lists });
}
