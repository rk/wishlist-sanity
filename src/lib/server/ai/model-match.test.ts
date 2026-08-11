import { assertEquals } from "@std/assert";
import {
  isMinistralFamily,
  isModelPresent,
  resolveInstalledModel,
} from "./model-match.ts";

const installed = [
  "llama3.2:latest",
  "ministral-3:3b",
  "ministral:8b",
];

Deno.test("isMinistralFamily recognizes ministral model names", () => {
  assertEquals(isMinistralFamily("ministral-3:8b"), true);
  assertEquals(isMinistralFamily("ministral:3b"), true);
  assertEquals(isMinistralFamily("ministral"), true);
  assertEquals(isMinistralFamily("llama3.2:latest"), false);
});

Deno.test("resolveInstalledModel prefers exact OLLAMA_MODEL tag", () => {
  assertEquals(resolveInstalledModel("ministral-3:3b", installed), "ministral-3:3b");
});

Deno.test("resolveInstalledModel matches another tag on the same base", () => {
  assertEquals(
    resolveInstalledModel("ministral-3:8b", installed),
    "ministral-3:3b",
  );
});

Deno.test("resolveInstalledModel falls back to any installed ministral:* model", () => {
  assertEquals(
    resolveInstalledModel("ministral-3:14b", installed),
    "ministral-3:3b",
  );
  assertEquals(resolveInstalledModel("ministral:8b", installed), "ministral:8b");
  assertEquals(
    resolveInstalledModel("ministral:14b", ["ministral:3b", "llama3.2:latest"]),
    "ministral:3b",
  );
});

Deno.test("resolveInstalledModel returns null when no match exists", () => {
  assertEquals(resolveInstalledModel("qwen3:8b", installed), null);
  assertEquals(isModelPresent("qwen3:8b", installed), false);
});

Deno.test("isModelPresent is true when a ministral fallback exists", () => {
  assertEquals(isModelPresent("ministral-3:8b", installed), true);
});
