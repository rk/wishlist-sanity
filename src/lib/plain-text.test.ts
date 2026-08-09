import { assertEquals } from "@std/assert";
import { markdownToPlainText } from "./plain-text.ts";

Deno.test("markdownToPlainText removes common markdown formatting", () => {
  const plain = markdownToPlainText(
    "**Summary:** *No promotions applied*; no dice/RPG items detected.",
  );
  assertEquals(plain, "Summary: No promotions applied; no dice/RPG items detected.");
});
