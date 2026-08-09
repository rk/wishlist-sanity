import { assertEquals } from "@std/assert";
import {
  parseDataUriBase64,
} from "./image-for-ollama.ts";

Deno.test("parseDataUriBase64 extracts raw base64 payload", () => {
  assertEquals(
    parseDataUriBase64("data:image/png;base64,abc123"),
    "abc123",
  );
  assertEquals(parseDataUriBase64("https://example.com/a.png"), null);
});
