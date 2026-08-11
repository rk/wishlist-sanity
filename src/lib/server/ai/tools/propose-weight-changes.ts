import { getItemById } from "$lib/server/db";
import { appendPlanChange } from "$lib/server/ai/plans";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const proposeWeightChangesToolDefinition = {
  type: "function" as const,
  function: {
    name: "propose_weight_changes",
    description:
      'Propose weight changes to reorder items. Lower weight appears first. Use mode "set" when the user names a target weight (e.g. promote to -5 → mode set, value -5). Use mode "delta" only when adjusting relatively without a target (e.g. promote → delta -10).',
    parameters: {
      type: "object",
      required: ["item_ids", "mode", "value"],
      properties: {
        item_ids: {
          type: "array",
          items: { type: "integer" },
          description: "Item ids from search_items or list_items",
        },
        mode: {
          type: "string",
          enum: ["set", "delta"],
          description:
            'set = absolute target weight; delta = add value to current weight. Prefer set when the user says "to N".',
        },
        value: {
          type: "integer",
          description:
            "For set: the exact new weight (e.g. -5). For delta: the adjustment (e.g. -10).",
        },
      },
    },
  },
};

export function computeProposedWeight(
  before: number,
  mode: "set" | "delta",
  value: number,
): number {
  return mode === "set" ? Math.trunc(value) : before + Math.trunc(value);
}

export function executeProposeWeightChanges(
  args: Record<string, unknown>,
  ctx: ToolContext,
): { proposals: { item_id: number; before: number; after: number }[] } {
  const itemIds = Array.isArray(args.item_ids)
    ? args.item_ids.map((id) => Number(id)).filter((id) => Number.isInteger(id))
    : [];
  const mode = String(args.mode ?? "");
  const value = Number(args.value);

  if (itemIds.length === 0) {
    throw new Error("propose_weight_changes requires at least one item id.");
  }

  if (mode !== "set" && mode !== "delta") {
    throw new Error('mode must be "set" or "delta".');
  }

  if (!Number.isFinite(value)) {
    throw new Error("value must be a number.");
  }

  const proposals: { item_id: number; before: number; after: number }[] = [];

  for (const itemId of itemIds) {
    const item = getItemById(itemId);
    if (!item || item.list_id !== ctx.listId) {
      throw new Error(`Item ${itemId} is not in this list.`);
    }

    const before = item.weight;
    const after = computeProposedWeight(before, mode, value);
    if (before === after) {
      continue;
    }

    appendPlanChange(ctx.planId, {
      kind: "weight",
      itemId,
      title: item.title,
      before,
      after,
    });

    proposals.push({ item_id: itemId, before, after });
  }

  return { proposals };
}
