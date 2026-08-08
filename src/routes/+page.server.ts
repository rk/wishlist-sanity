import { fail } from "@sveltejs/kit";
import { createWishlist, listWishlists } from "$lib/server/db";
import { getEnv } from "$lib/server/env";
import { slugify } from "$lib/slug";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async () => {
  return {
    lists: listWishlists(),
    extension: {
      apiOrigin: getEnv("IMPORT_API_ORIGIN") ?? "http://localhost:5173",
      extensionIdConfigured: Boolean(getEnv("IMPORT_EXTENSION_ID")),
      tokenConfigured: Boolean(getEnv("IMPORT_API_TOKEN")),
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

  publishAll: async () => {
    try {
      const { buildStaticSite } = await import("$lib/server/publish/build");
      const { publishSite } = await import("$lib/server/publish/ftp");
      const build = buildStaticSite();
      const upload = await publishSite(build.outputDir);
      return {
        publishSuccess:
          `Published ${build.itemCount} items (${upload.uploadedFiles} files uploaded).`,
      };
    } catch (error) {
      return fail(500, {
        publishError: error instanceof Error
          ? error.message
          : "Publish failed.",
      });
    }
  },
};
