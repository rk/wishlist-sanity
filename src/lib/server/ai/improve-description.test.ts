import { assertEquals } from "@std/assert";
import {
  buildImproveDescriptionPrompt,
  normalizeClientImageBase64,
} from "./improve-description.ts";

Deno.test("buildImproveDescriptionPrompt asks for terse product copy", () => {
  const prompt = buildImproveDescriptionPrompt({
    title: "Sony WH-1000XM5 Wireless Industry Leading Noise Canceling Headphones",
    description: null,
    notes: null,
    hasImage: true,
  });

  assertEquals(prompt.includes("terse plain-language"), true);
  assertEquals(prompt.includes("not marketing copy"), true);
  assertEquals(prompt.includes("Amazon"), true);
});

Deno.test("normalizeClientImageBase64 accepts raw base64 and rejects URLs", () => {
  assertEquals(normalizeClientImageBase64("YWJjMTIz"), "YWJjMTIz");
  assertEquals(
    normalizeClientImageBase64("data:image/png;base64,YWJjMTIz"),
    "YWJjMTIz",
  );
  assertEquals(normalizeClientImageBase64("https://example.com/a.jpg"), null);
});
