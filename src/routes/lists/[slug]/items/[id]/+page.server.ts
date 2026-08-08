import { error, fail, redirect } from "@sveltejs/kit";
import { detectOllama } from "$lib/server/ai/detect";
import { isOllamaEnabled } from "$lib/server/ai/config";
import { crawlUrl } from "$lib/server/crawl";
import {
  getItemById,
  getWishlistBySlug,
  refreshItemFromCrawl,
  updateItem,
} from "$lib/server/db";
import { parsePrice } from "$lib/server/pricing";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
  const list = getWishlistBySlug(params.slug);
  if (!list) {
    throw error(404, "List not found");
  }

  const item = getItemById(Number(params.id));
  if (!item || item.list_id !== list.id) {
    throw error(404, "Item not found");
  }

  const ollama = await detectOllama();

  return {
    list,
    item,
    ollama: {
      ...ollama,
      enabled: isOllamaEnabled(),
      ready: isOllamaEnabled() && ollama.available && ollama.modelPresent,
    },
  };
};

export const actions: Actions = {
  save: async ({ params, request }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { saveError: "List not found." });
    }

    const item = getItemById(Number(params.id));
    if (!item || item.list_id !== list.id) {
      return fail(404, { saveError: "Item not found." });
    }

    const data = await request.formData();
    const title = String(data.get("title") ?? "").trim();
    const url = String(data.get("url") ?? "").trim();
    const howToBuy = String(data.get("how_to_buy") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const imageUrl = String(data.get("image_url") ?? "").trim();
    const notes = String(data.get("notes") ?? "").trim();
    const price = parsePrice(String(data.get("price") ?? ""));
    const purchased = data.get("purchased") === "on";
    const weightRaw = String(data.get("weight") ?? "0").trim();
    const weight = Number.parseInt(weightRaw, 10);

    if (!title) {
      return fail(400, { saveError: "Title is required." });
    }

    if (Number.isNaN(weight)) {
      return fail(400, { saveError: "Weight must be a whole number." });
    }

    try {
      updateItem(item.id, {
        title,
        url: url || null,
        howToBuy: howToBuy || null,
        description: description || null,
        imageUrl: imageUrl || null,
        price,
        notes: notes || null,
        weight,
        purchased,
      });
    } catch (saveError) {
      return fail(400, {
        saveError: saveError instanceof Error
          ? saveError.message
          : "Could not save item.",
      });
    }

    throw redirect(303, `/lists/${list.slug}`);
  },

  refresh: async ({ params }) => {
    const list = getWishlistBySlug(params.slug);
    if (!list) {
      return fail(404, { refreshError: "List not found." });
    }

    const item = getItemById(Number(params.id));
    if (!item?.url || item.list_id !== list.id) {
      return fail(400, { refreshError: "Only URL items can be refreshed." });
    }

    try {
      const crawl = await crawlUrl(item.url);
      refreshItemFromCrawl(item.id, crawl);
    } catch (refreshError) {
      return fail(400, {
        refreshError: refreshError instanceof Error
          ? refreshError.message
          : "Could not refresh item.",
      });
    }

    return { refreshSuccess: true };
  },
};
