import type { Message, ToolCall } from "ollama";
import {
  assertOllamaReady,
  resolveModelForChat,
  getOllamaClient,
} from "$lib/server/ai/client";
import {
  createPlan,
  toPublicPlan,
  updatePlanSummary,
} from "$lib/server/ai/plans";
import { executeTool, toolDefinitions } from "$lib/server/ai/tools/registry";
import { markdownToPlainText } from "$lib/plain-text";
import type { AiPlan } from "$lib/types";

const MAX_TOOL_ROUNDS = 5;

function buildSystemPrompt(input: {
  listName: string;
  listSlug: string;
  itemCount: number;
}): string {
  return [
    "You are a wishlist admin assistant.",
    `List: ${input.listName} (${input.listSlug}) with ${input.itemCount} items.`,
    "Use the provided tools to fulfill the user's instruction.",
    "Search: words joined by space are AND. Use OR between alternatives (e.g. dice OR rpg).",
    "To promote items, use negative weight deltas or set weight to a lower number.",
    "When the user says set weight to N, use propose_weight_changes mode set with value N.",
    "When the user says promote or demote without a target weight, use mode delta.",
    "Search supports fuzzy text, tier:$ through tier:$$$$, tier:unpriced, and NOT exclusions.",
    "Reply in plain text only for your final summary. No markdown, bullets, or bold.",
  ].join(" ");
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

  const plan = createPlan({
    listId: input.listId,
    instruction: input.instruction,
  });

  const ctx = {
    listId: input.listId,
    planId: plan.id,
  };

  const messages: Message[] = [
    {
      role: "system",
      content: buildSystemPrompt(input),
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

    const toolCalls = response.message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      summary = response.message.content?.trim() ?? "";
      break;
    }

    for (const call of toolCalls) {
      summary = await runToolCall(call, ctx, messages, summary);
    }
  }

  if (!summary) {
    summary = plan.changes.length > 0
      ? `Proposed ${plan.changes.length} change(s).`
      : "No changes proposed.";
  }

  summary = markdownToPlainText(summary);
  if (plan.changes.length > 0 && !summary) {
    summary = `Proposed ${plan.changes.length} change(s).`;
  }

  updatePlanSummary(plan.id, summary);
  return toPublicPlan(plan);
}

async function runToolCall(
  call: ToolCall,
  ctx: { listId: number; planId: string },
  messages: Message[],
  previousSummary: string,
): Promise<string> {
  const name = call.function.name;
  let content = "";

  try {
    const args = parseToolArguments(call.function.arguments);
    const result = executeTool(name, args, ctx);
    content = JSON.stringify(result);
  } catch (error) {
    content = JSON.stringify({
      error: error instanceof Error ? error.message : "Tool failed.",
    });
  }

  messages.push({
    role: "tool",
    tool_name: name,
    content,
  });

  return previousSummary;
}
