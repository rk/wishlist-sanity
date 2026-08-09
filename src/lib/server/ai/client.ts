import { Ollama } from "ollama";
import {
  getOllamaHost,
  getOllamaModel,
  isOllamaEnabled,
} from "$lib/server/ai/config";
import { detectOllama } from "$lib/server/ai/detect";

let client: Ollama | null = null;

export function getOllamaClient(): Ollama {
  if (!client) {
    client = new Ollama({ host: getOllamaHost() });
  }
  return client;
}

export async function assertOllamaReady(): Promise<void> {
  if (!isOllamaEnabled()) {
    throw new Error("Ollama is disabled. Set OLLAMA_ENABLED=true in .env.");
  }

  const status = await detectOllama();
  if (!status.available) {
    throw new Error(
      "Ollama is not reachable. Install it from https://ollama.com and ensure it is running.",
    );
  }

  if (!status.modelPresent || !status.resolvedModel) {
    throw new Error(
      `Model "${status.model}" is not installed. Set OLLAMA_MODEL in .env to your exact tag, or pull a Ministral model (for example: ollama pull ${status.model}).`,
    );
  }
}

/** Preferred tag from .env (`OLLAMA_MODEL`). */
export function getConfiguredModel(): string {
  return getOllamaModel();
}

/** Installed tag to pass to Ollama chat (exact env match or Ministral fallback). */
export async function resolveModelForChat(): Promise<string> {
  const status = await detectOllama();
  await assertOllamaReady();
  return status.resolvedModel!;
}
