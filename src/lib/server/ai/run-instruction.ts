import type { Message, ToolCall } from "ollama";
import {
  assertOllamaReady,
  resolveModelForChat,
  getOllamaClient,
} from "$lib/server/ai/client";
import {
  appendPlanDecision,
  appendPlanToolCall,
  createPlan,
  getPlan,
  toPublicPlan,
  updatePlanSummary,
} from "$lib/server/ai/plans";
import { executeTool, toolDefinitions } from "$lib/server/ai/tools/registry";
import { proposeWeightChangesToolDefinition } from "$lib/server/ai/tools/propose-weight-changes";
import { getItemById } from "$lib/server/db";
import type { AiPlan, AiToolCall } from "$lib/types";

const MAX_TOOL_ROUNDS = 5;

/** Detect absolute target weights like "to -5", "set weight to 0", "promote … to -5". */
export function extractTargetWeight(instruction: string): number | null {
  const patterns = [
    /\b(?:set|change|update|move|put)\s+(?:(?:the|their|its)\s+)?(?:weight\s+)?to\s+(-?\d+)\b/i,
    /\b(?:weight|weights)\s+to\s+(-?\d+)\b/i,
    /\bto\s+weight\s+(-?\d+)\b/i,
    /\b(?:promote|demote|boost|raise|lower)\b[\s\S]{0,80}?\bto\s+(-?\d+)\b/i,
  ];

  for (const pattern of patterns) {
    const match = instruction.match(pattern);
    if (match) {
      return Number.parseInt(match[1], 10);
    }
  }

  return null;
}

function buildSystemPrompt(input: {
  listName: string;
  listSlug: string;
  itemCount: number;
  targetWeight: number | null;
}): string {
  const parts = [
    "You are a wishlist admin assistant.",
    `List: ${input.listName} (${input.listSlug}) with ${input.itemCount} items.`,
    "Tools are already scoped to this list. Never invent or pass a list_id.",
    "Use the provided tools to fulfill the user's instruction.",
    "Success requires a propose_* tool call whenever items need changes. Never describe changes without proposing them. Never tell the user to edit manually.",
    "Search: words joined by space are AND. Use OR between alternatives (e.g. dice OR rpg).",
    "Prefer concise search queries with only product keywords (e.g. \"dice OR rpg\"), not the full instruction.",
    "Weight rules:",
  ];

  if (input.targetWeight !== null) {
    parts.push(
      `The user named target weight ${input.targetWeight}. After finding matching items that are not already at that weight, you MUST call propose_weight_changes with mode "set" and value ${input.targetWeight} (not delta).`,
    );
  } else {
    parts.push(
      'If the user gives a target weight (e.g. "to -5", "set to 0"), use mode "set" with that value.',
      'Only use mode "delta" when they say promote/demote without naming a target weight (e.g. "promote tea items" → delta -10).',
    );
  }

  parts.push(
    "Never invent item ids. Use ids returned by search_items or list_items.",
    "Summarize only after any required propose_* tool returns.",
    "Search supports fuzzy text, tier:$ through tier:$$$$, tier:unpriced, and NOT exclusions.",
    "Reply with a short markdown summary of what you proposed and why.",
  );

  return parts.join(" ");
}

function parseToolArguments(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    return JSON.parse(raw) as Record<string, unknown>;
  }
  if (raw && typeof raw === "object") {
    return raw as Record<string, unknown>;
  }
  return {};
}

export async function runInstruction(input: {
  listId: number;
  listName: string;
  listSlug: string;
  itemCount: number;
  instruction: string;
}): Promise<AiPlan> {
  await assertOllamaReady();

  const targetWeight = extractTargetWeight(input.instruction);

  const plan = createPlan({
    listId: input.listId,
    instruction: input.instruction,
  });

  const ctx = {
    listId: input.listId,
    planId: plan.id,
    targetWeight,
  };

  const messages: Message[] = [
    {
      role: "system",
      content: buildSystemPrompt({
        listName: input.listName,
        listSlug: input.listSlug,
        itemCount: input.itemCount,
        targetWeight,
      }),
    },
    {
      role: "user",
      content: input.instruction,
    },
  ];

  const client = getOllamaClient();
  const model = await resolveModelForChat();
  let summary = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const response = await client.chat({
      model,
      messages,
      tools: toolDefinitions,
      stream: false,
    });

    messages.push(response.message);

    const assistantContent = response.message.content?.trim() ?? "";
    if (assistantContent) {
      appendPlanDecision(plan.id, assistantContent);
    }

    const toolCalls = response.message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      summary = assistantContent;
      break;
    }

    for (const call of toolCalls) {
      await runToolCall(call, ctx, messages);
    }
  }

  let stored = getPlan(plan.id);
  if (
    stored &&
    targetWeight !== null &&
    !hasSuccessfulProposeCall(stored.toolCalls)
  ) {
    const pendingIds = itemIdsNeedingTargetWeight(
      stored.toolCalls,
      ctx.listId,
      targetWeight,
    );

    if (pendingIds.length > 0) {
      summary = await forceProposeWeightRound({
        client,
        model,
        messages,
        ctx,
        planId: plan.id,
        targetWeight,
        itemIds: pendingIds,
      });
      stored = getPlan(plan.id);
    }
  }

  stored = getPlan(plan.id) ?? plan;
  const pendingAfterForce = targetWeight === null
    ? []
    : itemIdsNeedingTargetWeight(stored.toolCalls, ctx.listId, targetWeight);

  if (
    pendingAfterForce.length > 0 &&
    !hasSuccessfulProposeCall(stored.toolCalls)
  ) {
    throw new Error(
      `Model found ${pendingAfterForce.length} item(s) that need weight ${targetWeight} but did not call propose_weight_changes.`,
    );
  }

  if (
    !summary ||
    (stored.changes.length > 0 && summaryLooksLikeNoChanges(summary))
  ) {
    summary = stored.changes.length > 0
      ? `Proposed **${stored.changes.length}** change(s).`
      : summary || "No changes proposed.";
  }

  updatePlanSummary(plan.id, summary);
  return toPublicPlan(getPlan(plan.id) ?? stored);
}

async function forceProposeWeightRound(input: {
  client: ReturnType<typeof getOllamaClient>;
  model: string;
  messages: Message[];
  ctx: { listId: number; planId: string; targetWeight: number | null };
  planId: string;
  targetWeight: number;
  itemIds: number[];
}): Promise<string> {
  const forceMessage = [
    `You already found item ids that need updates: ${input.itemIds.join(", ")}.`,
    `Call propose_weight_changes now with mode "set", value ${input.targetWeight}, and item_ids set to those ids.`,
    "Do not reply with only text. A propose_weight_changes tool call is required.",
  ].join(" ");

  input.messages.push({
    role: "user",
    content: forceMessage,
  });
  appendPlanDecision(input.planId, `System: forcing propose_weight_changes for ids ${input.itemIds.join(", ")}.`);

  const response = await input.client.chat({
    model: input.model,
    messages: input.messages,
    tools: [proposeWeightChangesToolDefinition],
    stream: false,
  });

  input.messages.push(response.message);

  const assistantContent = response.message.content?.trim() ?? "";
  if (assistantContent) {
    appendPlanDecision(input.planId, assistantContent);
  }

  const toolCalls = response.message.tool_calls ?? [];
  for (const call of toolCalls) {
    await runToolCall(call, input.ctx, input.messages);
  }

  return assistantContent;
}

function summaryLooksLikeNoChanges(summary: string): boolean {
  return /no changes (were )?proposed/i.test(summary) ||
    /manually promote/i.test(summary) ||
    /action needed:\s*manually/i.test(summary);
}

export function hasSuccessfulProposeCall(toolCalls: AiToolCall[]): boolean {
  return toolCalls.some((call) =>
    call.name.startsWith("propose_") && !call.error
  );
}

export function itemIdsNeedingTargetWeight(
  toolCalls: AiToolCall[],
  listId: number,
  targetWeight: number,
): number[] {
  return collectSearchMatchIds(toolCalls).filter((itemId) => {
    const item = getItemById(itemId);
    return Boolean(item && item.list_id === listId && item.weight !== targetWeight);
  });
}

export function collectSearchMatchIds(toolCalls: AiToolCall[]): number[] {
  const ids: number[] = [];
  const seen = new Set<number>();

  for (const call of toolCalls) {
    if (call.error || call.name !== "search_items") {
      continue;
    }
    const result = call.result as {
      matches?: { id?: unknown }[];
    } | undefined;
    for (const match of result?.matches ?? []) {
      const id = Number(match.id);
      if (!Number.isInteger(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      ids.push(id);
    }
  }

  return ids;
}

async function runToolCall(
  call: ToolCall,
  ctx: { listId: number; planId: string; targetWeight: number | null },
  messages: Message[],
): Promise<void> {
  const name = call.function.name;
  let args: Record<string, unknown> = {};
  let content = "";

  try {
    args = normalizeToolArguments(
      name,
      parseToolArguments(call.function.arguments),
      ctx.targetWeight,
    );
    const result = executeTool(name, args, ctx);
    content = JSON.stringify(result);
    appendPlanToolCall(ctx.planId, {
      name,
      arguments: args,
      result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool failed.";
    content = JSON.stringify({ error: message });
    appendPlanToolCall(ctx.planId, {
      name,
      arguments: args,
      error: message,
    });
  }

  messages.push({
    role: "tool",
    tool_name: name,
    content,
  });
}

/** Drop model-invented list_id; coerce weight mode when a target was named. */
export function normalizeToolArguments(
  name: string,
  args: Record<string, unknown>,
  targetWeight: number | null,
): Record<string, unknown> {
  const { list_id: _ignored, ...rest } = args;

  if (name === "propose_weight_changes" && targetWeight !== null) {
    return {
      ...rest,
      mode: "set",
      value: targetWeight,
    };
  }

  return rest;
}
