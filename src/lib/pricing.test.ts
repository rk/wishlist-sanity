import { assertEquals } from "@std/assert";
import { displayPriceTier, priceToTier } from "./pricing.ts";

Deno.test("priceToTier uses updated breakpoints", () => {
  assertEquals(priceToTier(25), "$");
  assertEquals(priceToTier(26), "$$");
  assertEquals(priceToTier(50), "$$");
  assertEquals(priceToTier(51), "$$$");
  assertEquals(priceToTier(100), "$$$");
  assertEquals(priceToTier(101), "$$$$");
  assertEquals(priceToTier(null), null);
});

Deno.test("displayPriceTier derives from numeric price", () => {
  assertEquals(displayPriceTier(75), "$$$");
});
