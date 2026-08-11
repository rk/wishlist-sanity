import { error, json } from "@sveltejs/kit";
import { rollbackPlan } from "$lib/server/ai/plans";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null) as { planId?: string } | null;
  const planId = body?.planId?.trim();

  if (!planId) {
    throw error(400, "planId is required.");
  }

  try {
    const restored = rollbackPlan(planId);
    return json({ restored });
  } catch (rollbackError) {
    throw error(400, rollbackError instanceof Error ? rollbackError.message : "Rollback failed.");
  }
};
