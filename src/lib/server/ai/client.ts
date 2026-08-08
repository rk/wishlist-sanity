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

  if (!status.modelPresent) {
    throw new Error(
      `Model "${status.model}" is not installed. Run: ollama pull ${status.model}`,
    );
  }
}

export function getConfiguredModel(): string {
  return getOllamaModel();
}
