import { assertEquals } from "@std/assert";
import { buildItemSearchMatcher } from "./item-search.ts";

Deno.test("buildItemSearchMatcher matches all items for empty query", () => {
  const match = buildItemSearchMatcher("   ");
  assertEquals(match("Anything"), true);
});

Deno.test("buildItemSearchMatcher matches substring and fuzzy titles", () => {
  const match = buildItemSearchMatcher("mug");
  assertEquals(match("Ceramic mug"), true);
  assertEquals(match("Coffee Mug Set"), true);

  const fuzzy = buildItemSearchMatcher("cmg");
  assertEquals(fuzzy("Ceramic mug"), true);
  assertEquals(fuzzy("Silver teapot"), false);
});

Deno.test("buildItemSearchMatcher handles unicode code points", () => {
  const match = buildItemSearchMatcher("🎁");
  assertEquals(match("Gift 🎁 wrap"), true);
});
