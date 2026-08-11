import type { Message } from "ollama";
import {
  assertOllamaReady,
  resolveModelForChat,
  getOllamaClient,
} from "$lib/server/ai/client";
import { getItemById } from "$lib/server/db";

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_IMAGE_BASE64_LENGTH = 6_000_000;

export function normalizeClientImageBase64(input: string | undefined): string | null {
  if (!input?.trim()) {
    return null;
  }

  const trimmed = input.trim();
  if (trimmed.startsWith("data:")) {
    const commaIndex = trimmed.indexOf(",");
    if (commaIndex === -1) {
      return null;
    }
    return normalizeClientImageBase64(trimmed.slice(commaIndex + 1));
  }

  if (trimmed.length > MAX_IMAGE_BASE64_LENGTH || !BASE64_PATTERN.test(trimmed)) {
    return null;
  }

  return trimmed;
}

export function buildImproveDescriptionPrompt(input: {
  title: string;
  description: string | null;
  notes: string | null;
  hasImage: boolean;
}): string {
  return [
    "Write a terse plain-language product description in one or two short sentences.",
    "State what the product is in clear, readable terms — not marketing copy, not gift-guide tone.",
    "Make it more intelligible than a typical scraped marketplace title (especially Amazon).",
    "Do not mention prices, shipping, or how to buy.",
    `Title: ${input.title}`,
    input.description ? `Current description: ${input.description}` : "",
    input.notes ? `Notes: ${input.notes}` : "",
    input.hasImage ? "" : "No product image was provided; use title and text only.",
  ].filter(Boolean).join("\n");
}

export async function improveItemDescription(
  itemId: number,
  imageBase64?: string,
): Promise<string> {
  await assertOllamaReady();

  const item = getItemById(itemId);
  if (!item) {
    throw new Error("Item not found.");
  }

  const normalizedImage = normalizeClientImageBase64(imageBase64);

  const prompt = buildImproveDescriptionPrompt({
    title: item.title,
    description: item.description,
    notes: item.notes,
    hasImage: Boolean(normalizedImage),
  });

  const message: Message = {
    role: "user",
    content: prompt,
    ...(normalizedImage ? { images: [normalizedImage] } : {}),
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
