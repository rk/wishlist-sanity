#!/usr/bin/env -S deno run -A --env --sloppy-imports
import { detectOllama } from "../src/lib/server/ai/detect.ts";
import { isOllamaEnabled } from "../src/lib/server/ai/config.ts";

const status = await detectOllama();

if (!isOllamaEnabled()) {
  console.log("Ollama is disabled (OLLAMA_ENABLED=false).");
  Deno.exit(0);
}

console.log(`Host: ${status.host}`);
console.log(`Model: ${status.model}`);

if (!status.available) {
  console.error("Ollama is not reachable. Install from https://ollama.com and start the app.");
  Deno.exit(1);
}

console.log("Ollama is reachable.");

if (!status.modelPresent) {
  console.error(`Model not found. Run: ollama pull ${status.model}`);
  Deno.exit(1);
}

console.log("Configured model is installed.");
