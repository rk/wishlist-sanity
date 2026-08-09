import { error, json } from "@sveltejs/kit";
import { improveItemDescription } from "$lib/server/ai/improve-description";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null) as {
    itemId?: number;
    imageBase64?: string;
  } | null;
  const itemId = Number(body?.itemId);

  if (!Number.isInteger(itemId) || itemId < 1) {
    throw error(400, "itemId is required.");
  }

  try {
    const suggestedDescription = await improveItemDescription(
      itemId,
      body?.imageBase64,
    );
    return json({ suggestedDescription });
  } catch (improveError) {
    throw error(503, improveError instanceof Error ? improveError.message : "Improve failed.");
  }
};
