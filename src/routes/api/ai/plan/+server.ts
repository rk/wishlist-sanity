import { error, json } from "@sveltejs/kit";
import { runInstruction } from "$lib/server/ai/run-instruction";
import { getWishlistBySlug, listItemsForWishlist } from "$lib/server/db";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null) as {
    listSlug?: string;
    instruction?: string;
    itemId?: number;
  } | null;

  const listSlug = body?.listSlug?.trim();
  const instruction = body?.instruction?.trim();

  if (!listSlug || !instruction) {
    throw error(400, "listSlug and instruction are required.");
  }

  const list = getWishlistBySlug(listSlug);
  if (!list) {
    throw error(404, "List not found.");
  }

  try {
    const plan = await runInstruction({
      listId: list.id,
      listName: list.name,
      listSlug: list.slug,
      itemCount: listItemsForWishlist(list.id).length,
      instruction: body?.itemId
        ? `${instruction} (focus item id ${body.itemId})`
        : instruction,
    });

    return json({
      planId: plan.id,
      summary: plan.summary,
      changes: plan.changes,
      decisions: plan.decisions,
      toolCalls: plan.toolCalls,
    });
  } catch (planError) {
    throw error(503, planError instanceof Error ? planError.message : "AI planning failed.");
  }
};
