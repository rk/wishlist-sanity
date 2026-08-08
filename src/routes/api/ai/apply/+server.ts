import { error, json } from "@sveltejs/kit";
import { applyPlan } from "$lib/server/ai/plans";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null) as { planId?: string } | null;
  const planId = body?.planId?.trim();

  if (!planId) {
    throw error(400, "planId is required.");
  }

  try {
    const result = applyPlan(planId);
    return json({ applied: true, rollbackPlanId: result.rollbackPlanId });
  } catch (applyError) {
    throw error(400, applyError instanceof Error ? applyError.message : "Apply failed.");
  }
};
