import { error, fail } from "@sveltejs/kit";
import { crawlUrl, normalizeUrl } from "$lib/server/crawl";
import {
  createItem,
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
  addItem: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { addError: "List not found." });
    }

    const data = await request.formData();
    const title = String(data.get("title") ?? "").trim();
    const rawUrl = String(data.get("url") ?? "").trim();
    const howToBuy = String(data.get("how_to_buy") ?? "").trim();
    const notes = String(data.get("notes") ?? "").trim();
    const priceInput = String(data.get("price") ?? "").trim();
    const price = priceInput ? parsePrice(priceInput) : null;

    if (priceInput && price == null) {
      return fail(400, { addError: "Price must be a valid number." });
    }

    try {
      if (rawUrl) {
        const url = normalizeUrl(rawUrl);
        const crawl = await crawlUrl(url);

        createItem({
          listId: list.id,
          title: title || crawl.title?.trim() || url,
          price,
          url,
          howToBuy: howToBuy || null,
          notes: notes || null,
          crawl,
        });
      } else {
        if (!title) {
          return fail(400, { addError: "Title is required without a URL." });
        }

        if (price == null) {
          return fail(400, { addError: "Price is required without a URL." });
        }

        if (!howToBuy) {
          return fail(400, {
            addError: "How-to-buy instructions are required without a URL.",
          });
        }

        createItem({
          listId: list.id,
          title,
          price,
          howToBuy,
          notes: notes || null,
        });
      }
    } catch (addError) {
      return fail(400, {
        addError: addError instanceof Error
          ? addError.message
          : "Could not add item.",
      });
    }

    return { addSuccess: true };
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
};
