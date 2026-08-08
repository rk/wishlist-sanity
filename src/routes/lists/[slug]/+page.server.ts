import { error, fail } from "@sveltejs/kit";
import { crawlUrl, normalizeUrl } from "$lib/server/crawl";
import {
  createInstructionItem,
  createUrlItem,
  deleteItem,
  getWishlistBySlug,
  listItemsForWishlist,
  refreshItemFromCrawl,
} from "$lib/server/db";
import { parsePrice } from "$lib/server/pricing";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
  const list = getWishlistBySlug(params.slug);
  if (!list) {
    throw error(404, "List not found");
  }

  return {
    list,
    items: listItemsForWishlist(list.id),
  };
};

export const actions: Actions = {
  addUrl: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { urlError: "List not found." });
    }

    const data = await request.formData();
    const rawUrl = String(data.get("url") ?? "").trim();
    const notes = String(data.get("notes") ?? "").trim();

    if (!rawUrl) {
      return fail(400, { urlError: "URL is required." });
    }

    try {
      const url = normalizeUrl(rawUrl);
      const crawl = await crawlUrl(url);
      createUrlItem({ listId: list.id, url, crawl, notes: notes || null });
    } catch (crawlError) {
      return fail(400, {
        urlError: crawlError instanceof Error
          ? crawlError.message
          : "Could not crawl that URL.",
      });
    }

    return { urlSuccess: true };
  },

  addInstruction: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { instructionError: "List not found." });
    }

    const data = await request.formData();
    const title = String(data.get("title") ?? "").trim();
    const howToBuy = String(data.get("how_to_buy") ?? "").trim();
    const notes = String(data.get("notes") ?? "").trim();
    const price = parsePrice(String(data.get("price") ?? ""));

    if (!title) {
      return fail(400, { instructionError: "Title is required." });
    }

    if (!howToBuy) {
      return fail(400, {
        instructionError: "How-to-buy instructions are required.",
      });
    }

    createInstructionItem({
      listId: list.id,
      title,
      howToBuy,
      price,
      notes: notes || null,
    });

    return { instructionSuccess: true };
  },

  refresh: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { refreshError: "List not found." });
    }

    const data = await request.formData();
    const itemId = Number(data.get("item_id"));

    const items = listItemsForWishlist(list.id);
    const item = items.find((entry) => entry.id === itemId);

    if (!item?.url) {
      return fail(400, { refreshError: "Only URL items can be refreshed." });
    }

    try {
      const crawl = await crawlUrl(item.url);
      refreshItemFromCrawl(item.id, crawl);
    } catch (refreshError) {
      return fail(400, {
        refreshError: refreshError instanceof Error
          ? refreshError.message
          : "Could not refresh that item.",
      });
    }

    return { refreshSuccess: true };
  },

  delete: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { deleteError: "List not found." });
    }

    const data = await request.formData();
    const itemId = Number(data.get("item_id"));
    deleteItem(itemId);
    return { deleteSuccess: true };
  },

  publishList: async ({ params }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { publishError: "List not found." });
    }

    try {
      const { buildStaticSite } = await import("$lib/server/publish/build");
      const { publishSite } = await import("$lib/server/publish/ftp");
      const build = buildStaticSite();
      const upload = await publishSite(build.outputDir);
      return {
        publishSuccess:
          `Published ${build.itemCount} items for all lists (${upload.uploadedFiles} files uploaded).`,
      };
    } catch (publishError) {
      return fail(500, {
        publishError: publishError instanceof Error
          ? publishError.message
          : "Publish failed.",
      });
    }
  },
};
