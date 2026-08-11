import { itemMatchesQuery } from "$lib/item-search";
import { listItemsForWishlist } from "$lib/server/db";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const searchItemsToolDefinition = {
  type: "function" as const,
  function: {
    name: "search_items",
    description:
      "Find items in the current wishlist using fuzzy text, NOT exclusions, and tier: price filters. Already scoped to the active list — do not pass a list id.",
    parameters: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          description:
            'Search query. Prefer product keywords only (e.g. "dice OR rpg"). Space-separated words match together (AND). Alternatives use OR or |. Instructional words like promote/demote/things and bare numbers are ignored. Also supports tier:$$ and NOT exclusions.',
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
  const query = String(args.query ?? "").trim();
  const includePurchased = Boolean(args.include_purchased);

  if (!query) {
    throw new Error("search_items requires a non-empty query.");
  }

  const matches = listItemsForWishlist(ctx.listId)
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
