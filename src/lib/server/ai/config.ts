import { getEnv } from "$lib/server/env";

const DEFAULT_HOST = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "ministral-3:8b";

export function getOllamaHost(): string {
  return getEnv("OLLAMA_HOST")?.trim() || DEFAULT_HOST;
}

export function getOllamaModel(): string {
  // Exact tag from .env; see resolveInstalledModel() for Ministral fallbacks.
  return getEnv("OLLAMA_MODEL")?.trim() || DEFAULT_MODEL;
}

export function isOllamaEnabled(): boolean {
  const value = getEnv("OLLAMA_ENABLED")?.trim().toLowerCase();
  if (!value) return true;
  return value !== "false" && value !== "0" && value !== "no";
}
