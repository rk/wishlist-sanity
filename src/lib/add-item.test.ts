import { assertEquals } from "@std/assert";
import { validateAddItemForm } from "./add-item.ts";

Deno.test("validateAddItemForm accepts URL-only add", () => {
  assertEquals(
    validateAddItemForm({
      title: "",
      rawUrl: "https://example.com/item",
      howToBuy: "",
      priceInput: "",
      price: null,
    }),
    null,
  );
});

Deno.test("validateAddItemForm requires title, price, and how-to-buy without URL", () => {
  assertEquals(
    validateAddItemForm({
      title: "",
      rawUrl: "",
      howToBuy: "",
      priceInput: "",
      price: null,
    }),
    "Title is required without a URL.",
  );

  assertEquals(
    validateAddItemForm({
      title: "Mug",
      rawUrl: "",
      howToBuy: "",
      priceInput: "",
      price: null,
    }),
    "Price is required without a URL.",
  );

  assertEquals(
    validateAddItemForm({
      title: "Mug",
      rawUrl: "",
      howToBuy: "",
      priceInput: "12",
      price: 12,
    }),
    "How-to-buy instructions are required without a URL.",
  );
});

Deno.test("validateAddItemForm rejects invalid optional price with URL", () => {
  assertEquals(
    validateAddItemForm({
      title: "",
      rawUrl: "https://example.com/item",
      howToBuy: "",
      priceInput: "abc",
      price: null,
    }),
    "Price must be a valid number.",
  );
});
