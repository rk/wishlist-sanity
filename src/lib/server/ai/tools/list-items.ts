import { displayPriceTier } from "$lib/pricing";
import { listItemsForWishlist } from "$lib/server/db";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const listItemsToolDefinition = {
  type: "function" as const,
  function: {
    name: "list_items",
    description:
      "List items in the current wishlist with id, title, weight, and price tier. Already scoped to the active list — do not pass a list id.",
    parameters: {
      type: "object",
      properties: {
        include_purchased: {
          type: "boolean",
          description: "Include purchased items (default false)",
        },
      },
    },
  },
};

export function executeListItems(
  args: Record<string, unknown>,
  ctx: ToolContext,
): { items: { id: number; title: string; weight: number; price_tier: string | null }[] } {
  const includePurchased = Boolean(args.include_purchased);

  const items = listItemsForWishlist(ctx.listId)
    .filter((item) => includePurchased || !item.purchased)
    .map((item) => ({
      id: item.id,
      title: item.title,
      weight: item.weight,
      price_tier: displayPriceTier(item.price),
    }));

  return { items };
}
