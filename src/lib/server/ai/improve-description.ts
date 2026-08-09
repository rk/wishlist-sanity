import type { Message } from "ollama";
import {
  assertOllamaReady,
  resolveModelForChat,
  getOllamaClient,
} from "$lib/server/ai/client";
import { getItemById } from "$lib/server/db";

export async function improveItemDescription(itemId: number): Promise<string> {
  await assertOllamaReady();

  const item = getItemById(itemId);
  if (!item) {
    throw new Error("Item not found.");
  }

  const prompt = [
    "Write a concise, friendly wishlist description for visitors.",
    "Use one or two sentences. Do not mention prices or purchasing steps.",
    `Title: ${item.title}`,
    item.description ? `Current description: ${item.description}` : "",
    item.notes ? `Notes: ${item.notes}` : "",
  ].filter(Boolean).join("\n");

  const message: Message = {
    role: "user",
    content: prompt,
    ...(item.image_url ? { images: [item.image_url] } : {}),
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
