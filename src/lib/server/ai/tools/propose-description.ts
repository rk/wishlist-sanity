import { getItemById } from "$lib/server/db";
import { appendPlanChange } from "$lib/server/ai/plans";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const proposeDescriptionToolDefinition = {
  type: "function" as const,
  function: {
    name: "propose_description",
    description: "Propose a new visitor-facing description for one item.",
    parameters: {
      type: "object",
      required: ["item_id", "text"],
      properties: {
        item_id: { type: "integer", description: "Item id" },
        text: { type: "string", description: "Suggested description text" },
      },
    },
  },
};

export function executeProposeDescription(
  args: Record<string, unknown>,
  ctx: ToolContext,
): { item_id: number; before: string | null; after: string } {
  const itemId = Number(args.item_id);
  const text = String(args.text ?? "").trim();

  if (!Number.isInteger(itemId) || itemId < 1) {
    throw new Error("item_id must be a positive integer.");
  }

  if (!text) {
    throw new Error("text is required.");
  }

  const item = getItemById(itemId);
  if (!item || item.list_id !== ctx.listId) {
    throw new Error(`Item ${itemId} is not in this list.`);
  }

  appendPlanChange(ctx.planId, {
    kind: "description",
    itemId,
    title: item.title,
    before: item.description,
    after: text,
  });

  return {
    item_id: itemId,
    before: item.description,
    after: text,
  };
}
