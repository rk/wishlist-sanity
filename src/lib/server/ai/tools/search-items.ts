import { itemMatchesQuery } from "$lib/item-search";
import { listItemsForWishlist } from "$lib/server/db";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const searchItemsToolDefinition = {
  type: "function" as const,
  function: {
    name: "search_items",
    description:
      "Find items in a list using fuzzy text, NOT exclusions, and tier: price filters.",
    parameters: {
      type: "object",
      required: ["list_id", "query"],
      properties: {
        list_id: { type: "integer", description: "Wishlist id" },
        query: {
          type: "string",
          description:
            'Search query. Space-separated words match together (AND). Alternatives use OR or | (e.g. "dice OR rpg", "tea|mug"). Also supports tier:$$ and NOT exclusions.',
        },
        include_purchased: {
          type: "boolean",
          description: "Include purchased items (default false)",
        },
      },
    },
  },
};

export function executeSearchItems(
  args: Record<string, unknown>,
  ctx: ToolContext,
): { matches: { id: number; title: string; weight: number }[] } {
  const listId = Number(args.list_id ?? ctx.listId);
  const query = String(args.query ?? "").trim();
  const includePurchased = Boolean(args.include_purchased);

  if (!query) {
    throw new Error("search_items requires a non-empty query.");
  }

  const matches = listItemsForWishlist(listId)
    .filter((item) => includePurchased || !item.purchased)
    .filter((item) =>
      itemMatchesQuery(
        {
          title: item.title,
          description: item.description,
          notes: item.notes,
          price: item.price,
        },
        query,
      )
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      weight: item.weight,
    }));

  return { matches };
}
