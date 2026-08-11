import { json } from "@sveltejs/kit";
import { detectOllama } from "$lib/server/ai/detect";
import { isOllamaEnabled } from "$lib/server/ai/config";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async () => {
  const status = await detectOllama();
  return json({
    ...status,
    enabled: isOllamaEnabled(),
  });
};
