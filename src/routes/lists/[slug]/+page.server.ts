import { error, fail } from "@sveltejs/kit";
import { validateAddItemForm } from "$lib/add-item";
import { detectOllama } from "$lib/server/ai/detect";
import { isOllamaEnabled } from "$lib/server/ai/config";
import { crawlUrl, normalizeUrl } from "$lib/server/crawl";
import {
  createItem,
  deleteItem,
  getItemById,
  getWishlistBySlug,
  listItemsForWishlist,
  refreshItemFromCrawl,
  updateWishlistDescription,
} from "$lib/server/db";
import { parsePrice } from "$lib/server/pricing";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
  const list = getWishlistBySlug(params.slug);
  if (!list) {
    throw error(404, "List not found");
  }

  const ollama = await detectOllama();

  return {
    list,
    items: listItemsForWishlist(list.id),
    ollama: {
      ...ollama,
      enabled: isOllamaEnabled(),
      ready: isOllamaEnabled() && ollama.available && ollama.modelPresent,
    },
  };
};

export const actions: Actions = {
  updateList: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { listSaveError: "List not found." });
    }

    const data = await request.formData();
    const description = String(data.get("description") ?? "").trim();

    try {
      updateWishlistDescription(list.id, description || null);
    } catch (saveError) {
      return fail(400, {
        listSaveError: saveError instanceof Error
          ? saveError.message
          : "Could not save list description.",
      });
    }

    return { listSaveSuccess: true };
  },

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

    const validationError = validateAddItemForm({
      title,
      rawUrl,
      howToBuy,
      priceInput,
      price,
    });
    if (validationError) {
      return fail(400, { addError: validationError });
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
    if (!Number.isInteger(itemId) || itemId < 1) {
      return fail(400, { deleteError: "Invalid item." });
    }

    const item = getItemById(itemId);
    if (!item || item.list_id !== list.id) {
      return fail(404, { deleteError: "Item not found." });
    }

    deleteItem(itemId);
    return { deleteSuccess: true };
  },
};
