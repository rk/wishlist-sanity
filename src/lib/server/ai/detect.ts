import { getOllamaHost, getOllamaModel, isOllamaEnabled } from "$lib/server/ai/config";

export interface OllamaDetectResult {
  enabled: boolean;
  host: string;
  model: string;
  available: boolean;
  modelPresent: boolean;
  models: string[];
}

interface TagsResponse {
  models?: { name: string }[];
}

export async function detectOllama(
  host = getOllamaHost(),
  model = getOllamaModel(),
): Promise<OllamaDetectResult> {
  const enabled = isOllamaEnabled();
  const base = {
    enabled,
    host,
    model,
    available: false,
    modelPresent: false,
    models: [] as string[],
  };

  if (!enabled) {
    return base;
  }

  try {
    const response = await fetch(`${host}/api/tags`, {
      signal: AbortSignal.timeout(2000),
    });

    if (!response.ok) {
      return base;
    }

    const payload = await response.json() as TagsResponse;
    const models = (payload.models ?? []).map((entry) => entry.name);
    const modelPresent = models.some((name) =>
      name === model || name.startsWith(`${model}:`)
    );

    return {
      enabled,
      host,
      model,
      available: true,
      modelPresent,
      models,
    };
  } catch {
    return base;
  }
}
