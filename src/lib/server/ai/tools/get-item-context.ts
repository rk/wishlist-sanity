import { displayPriceTier } from "$lib/pricing";
import { getItemById } from "$lib/server/db";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const getItemContextToolDefinition = {
  type: "function" as const,
  function: {
    name: "get_item_context",
    description: "Get full context for one wishlist item.",
    parameters: {
      type: "object",
      required: ["item_id"],
      properties: {
        item_id: { type: "integer", description: "Item id" },
      },
    },
  },
};

export function executeGetItemContext(
  args: Record<string, unknown>,
  ctx: ToolContext,
): Record<string, unknown> {
  const itemId = Number(args.item_id);
  if (!Number.isInteger(itemId) || itemId < 1) {
    throw new Error("item_id must be a positive integer.");
  }

  const item = getItemById(itemId);
  if (!item || item.list_id !== ctx.listId) {
    throw new Error(`Item ${itemId} is not in this list.`);
  }

  return {
    id: item.id,
    title: item.title,
    description: item.description,
    notes: item.notes,
    url: item.url,
    image_url: item.image_url,
    weight: item.weight,
    price: item.price,
    price_tier: displayPriceTier(item.price),
  };
}
