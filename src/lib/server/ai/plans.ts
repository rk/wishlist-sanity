import {
  bulkUpdateItemFields,
  getItemById,
} from "$lib/server/db";
import type { AiChange, AiPlan, AiToolCall } from "$lib/types";

const PLAN_TTL_MS = 30 * 60 * 1000;

interface StoredPlan extends AiPlan {
  createdAt: number;
  status: "pending" | "applied" | "discarded";
  rollbackSnapshot?: AiChange[];
}

const plans = new Map<string, StoredPlan>();

function pruneExpiredPlans(now = Date.now()): void {
  for (const [id, plan] of plans) {
    if (now - plan.createdAt > PLAN_TTL_MS) {
      plans.delete(id);
    }
  }
}

function upsertChange(changes: AiChange[], change: AiChange): void {
  const index = changes.findIndex((entry) =>
    entry.itemId === change.itemId && entry.kind === change.kind
  );
  if (index === -1) {
    changes.push(change);
    return;
  }
  changes[index] = change;
}

export function createPlan(input: {
  listId: number;
  instruction: string;
  summary?: string;
}): StoredPlan {
  pruneExpiredPlans();

  const plan: StoredPlan = {
    id: crypto.randomUUID(),
    listId: input.listId,
    instruction: input.instruction,
    summary: input.summary ?? "",
    changes: [],
    decisions: [],
    toolCalls: [],
    createdAt: Date.now(),
    status: "pending",
  };

  plans.set(plan.id, plan);
  return plan;
}

export function getPlan(planId: string): StoredPlan | null {
  pruneExpiredPlans();
  return plans.get(planId) ?? null;
}

export function appendPlanChange(planId: string, change: AiChange): AiChange {
  const plan = getPlan(planId);
  if (!plan || plan.status !== "pending") {
    throw new Error("Plan is not available for changes.");
  }

  upsertChange(plan.changes, change);
  return change;
}

export function appendPlanDecision(planId: string, decision: string): void {
  const plan = getPlan(planId);
  if (!plan || plan.status !== "pending") {
    throw new Error("Plan is not available for decisions.");
  }
  const trimmed = decision.trim();
  if (trimmed) {
    plan.decisions.push(trimmed);
  }
}

export function appendPlanToolCall(planId: string, toolCall: AiToolCall): void {
  const plan = getPlan(planId);
  if (!plan || plan.status !== "pending") {
    throw new Error("Plan is not available for tool calls.");
  }
  plan.toolCalls.push(toolCall);
}

export function updatePlanSummary(planId: string, summary: string): void {
  const plan = getPlan(planId);
  if (!plan) {
    throw new Error("Plan not found.");
  }
  plan.summary = summary.trim();
}

export function discardPlan(planId: string): void {
  const plan = getPlan(planId);
  if (!plan || plan.status !== "pending") {
    throw new Error("Plan is not pending.");
  }
  plan.status = "discarded";
}

function snapshotCurrentValues(changes: AiChange[]): AiChange[] {
  return changes.map((change) => {
    const item = getItemById(change.itemId);
    if (!item) {
      throw new Error(`Item ${change.itemId} not found.`);
    }

    if (change.kind === "weight") {
      return {
        kind: "weight",
        itemId: change.itemId,
        title: item.title,
        before: item.weight,
        after: item.weight,
      };
    }

    return {
      kind: "description",
      itemId: change.itemId,
      title: item.title,
      before: item.description,
      after: item.description ?? "",
    };
  });
}

function changesToUpdates(changes: AiChange[]): {
  id: number;
  weight?: number;
  description?: string | null;
}[] {
  const grouped = new Map<number, { id: number; weight?: number; description?: string | null }>();

  for (const change of changes) {
    const existing = grouped.get(change.itemId) ?? { id: change.itemId };
    if (change.kind === "weight") {
      existing.weight = change.after;
    } else {
      existing.description = change.after;
    }
    grouped.set(change.itemId, existing);
  }

  return [...grouped.values()];
}

export function applyPlan(planId: string): { rollbackPlanId: string } {
  const plan = getPlan(planId);
  if (!plan || plan.status !== "pending") {
    throw new Error("Plan is not pending.");
  }

  if (plan.changes.length === 0) {
    throw new Error("Plan has no changes to apply.");
  }

  plan.rollbackSnapshot = snapshotCurrentValues(plan.changes);
  bulkUpdateItemFields(changesToUpdates(plan.changes));
  plan.status = "applied";
  return { rollbackPlanId: plan.id };
}

export function rollbackPlan(planId: string): number {
  const plan = getPlan(planId);
  if (!plan || plan.status !== "applied" || !plan.rollbackSnapshot) {
    throw new Error("Plan cannot be rolled back.");
  }

  const restoreChanges = plan.rollbackSnapshot.map((change) => {
    if (change.kind === "weight") {
      return {
        kind: "weight" as const,
        itemId: change.itemId,
        title: change.title,
        before: change.after,
        after: change.before,
      };
    }

    return {
      kind: "description" as const,
      itemId: change.itemId,
      title: change.title,
      before: change.after,
      after: change.before ?? "",
    };
  });

  bulkUpdateItemFields(changesToUpdates(restoreChanges));
  plan.status = "discarded";
  return restoreChanges.length;
}

export function toPublicPlan(plan: StoredPlan): AiPlan {
  return {
    id: plan.id,
    listId: plan.listId,
    instruction: plan.instruction,
    summary: plan.summary,
    changes: plan.changes,
    decisions: plan.decisions,
    toolCalls: plan.toolCalls,
  };
}

/** Test helper */
export function clearPlansForTests(): void {
  plans.clear();
}
