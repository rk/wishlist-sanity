import type { AiChange, AiToolCall } from "$lib/types";

export interface AiPlanResponse {
  planId: string;
  summary: string;
  changes: AiChange[];
  decisions: string[];
  toolCalls: AiToolCall[];
}

export interface AiStatusResponse {
  enabled: boolean;
  host: string;
  model: string;
  resolvedModel: string | null;
  available: boolean;
  modelPresent: boolean;
  models: string[];
}

async function readJson<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({})) as T & { message?: string };
  if (!response.ok) {
    throw new Error(
      typeof payload.message === "string" ? payload.message : "Request failed.",
    );
  }
  return payload;
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  const response = await fetch("/api/ai/status");
  return readJson<AiStatusResponse>(response);
}

export async function createAiPlan(input: {
  listSlug: string;
  instruction: string;
  itemId?: number;
}): Promise<AiPlanResponse> {
  const response = await fetch("/api/ai/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return readJson<AiPlanResponse>(response);
}

export async function applyAiPlan(planId: string): Promise<{ rollbackPlanId: string }> {
  const response = await fetch("/api/ai/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId }),
  });
  return readJson<{ applied: boolean; rollbackPlanId: string }>(response);
}

export async function rollbackAiPlan(planId: string): Promise<{ restored: number }> {
  const response = await fetch("/api/ai/rollback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId }),
  });
  return readJson<{ restored: number }>(response);
}

export async function improveDescription(
  itemId: number,
  imageBase64?: string | null,
): Promise<string> {
  const response = await fetch("/api/ai/improve-description", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itemId, imageBase64: imageBase64 ?? undefined }),
  });
  const payload = await readJson<{ suggestedDescription: string }>(response);
  return payload.suggestedDescription;
}
