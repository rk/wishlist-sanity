import { fail } from "@sveltejs/kit";
import { createWishlist, listWishlists } from "$lib/server/db";
import { detectOllama } from "$lib/server/ai/detect";
import { isOllamaEnabled } from "$lib/server/ai/config";
import { getEnv } from "$lib/server/env";
import { syncPurchases } from "$lib/server/publish/sync-purchases";
import { slugify } from "$lib/slug";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async () => {
  const ollama = await detectOllama();

  return {
    lists: listWishlists(),
    extension: {
      apiOrigin: getEnv("IMPORT_API_ORIGIN") ?? "http://localhost:5173",
      extensionIdConfigured: Boolean(getEnv("IMPORT_EXTENSION_ID")),
      tokenConfigured: Boolean(getEnv("IMPORT_API_TOKEN")),
    },
    ollama: {
      ...ollama,
      enabled: isOllamaEnabled(),
      ready: isOllamaEnabled() && ollama.available && ollama.modelPresent,
    },
  };
};

export const actions: Actions = {
  createList: async ({ request }) => {
    const data = await request.formData();
    const name = String(data.get("name") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();

    if (!name) {
      return fail(400, { createError: "List name is required." });
    }

    const slug = slugify(name);
    if (!slug) {
      return fail(400, {
        createError: "Could not derive a valid slug from that name.",
      });
    }

    try {
      createWishlist({ slug, name, description: description || null });
    } catch {
      return fail(400, {
        createError: "A list with that name already exists.",
      });
    }

    return { createSuccess: true };
  },

  syncPurchases: async () => {
    try {
      const result = await syncPurchases();
      if (!result.ok) {
        return fail(500, { syncError: result.summary });
      }

      return {
        syncSuccess: result.summary,
      };
    } catch (error) {
      return fail(500, {
        syncError: error instanceof Error
          ? error.message
          : "Purchase sync failed.",
      });
    }
  },
};
