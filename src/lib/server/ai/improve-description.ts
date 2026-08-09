import type { Message } from "ollama";
import {
  assertOllamaReady,
  resolveModelForChat,
  getOllamaClient,
} from "$lib/server/ai/client";
import { imageUrlForOllama } from "$lib/server/ai/image-for-ollama";
import { getItemById } from "$lib/server/db";

export async function improveItemDescription(itemId: number): Promise<string> {
  await assertOllamaReady();

  const item = getItemById(itemId);
  if (!item) {
    throw new Error("Item not found.");
  }

  const imageBase64 = item.image_url
    ? await imageUrlForOllama(item.image_url)
    : null;

  const prompt = [
    "Write a concise, friendly wishlist description for visitors.",
    "Use one or two sentences. Do not mention prices or purchasing steps.",
    `Title: ${item.title}`,
    item.description ? `Current description: ${item.description}` : "",
    item.notes ? `Notes: ${item.notes}` : "",
    item.image_url && !imageBase64
      ? "Product image URL was unavailable; use title and text only."
      : "",
  ].filter(Boolean).join("\n");

  const message: Message = {
    role: "user",
    content: prompt,
    ...(imageBase64 ? { images: [imageBase64] } : {}),
  };

  const response = await getOllamaClient().chat({
    model: await resolveModelForChat(),
    messages: [message],
    stream: false,
  });

  const suggested = response.message.content?.trim();
  if (!suggested) {
    throw new Error("Model returned an empty description.");
  }

  return suggested;
}
