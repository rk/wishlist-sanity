import { assertEquals } from "@std/assert";
import { markdownToHtml, markdownToPlainText } from "./plain-text.ts";

Deno.test("markdownToPlainText removes common markdown formatting", () => {
  const plain = markdownToPlainText(
    "**Summary:** *No promotions applied*; no dice/RPG items detected.",
  );
  assertEquals(plain, "Summary: No promotions applied; no dice/RPG items detected.");
});

Deno.test("markdownToHtml renders emphasis lists and escapes HTML", () => {
  const html = markdownToHtml(
    "## Result\n\nFound **2** items:\n\n- Dice set\n- RPG gift\n\n<script>x</script>",
  );
  assertEquals(
    html,
    "<h2>Result</h2><p>Found <strong>2</strong> items:</p><ul><li>Dice set</li><li>RPG gift</li></ul><p>&lt;script&gt;x&lt;/script&gt;</p>",
  );
});
