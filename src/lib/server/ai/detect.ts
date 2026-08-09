import {
  getOllamaHost,
  getOllamaModel,
  isOllamaEnabled,
} from "$lib/server/ai/config";
import {
  isModelPresent,
  resolveInstalledModel,
} from "$lib/server/ai/model-match";

export interface OllamaDetectResult {
  enabled: boolean;
  host: string;
  /** Value from OLLAMA_MODEL in .env (preferred tag). */
  model: string;
  /** Installed tag selected for chat (may differ when falling back within Ministral). */
  resolvedModel: string | null;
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
    resolvedModel: null as string | null,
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
    const resolvedModel = resolveInstalledModel(model, models);
    const modelPresent = isModelPresent(model, models);

    return {
      enabled,
      host,
      model,
      resolvedModel,
      available: true,
      modelPresent,
      models,
    };
  } catch {
    return base;
  }
}
