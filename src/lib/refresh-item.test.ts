import { assertEquals } from "@std/assert";
import { mergeRefreshFromCrawl } from "./refresh-item.ts";

const existing = {
  title: "Custom title",
  description: "Keep me",
  image_url: "https://example.com/old.jpg",
  price: 30,
  price_tier: "$$" as const,
};

Deno.test("mergeRefreshFromCrawl keeps custom title and description", () => {
  const merged = mergeRefreshFromCrawl(existing, {
    title: "Crawled title",
    description: "New description",
    image_url: "https://example.com/new.jpg",
    price: 75,
    price_tier: "$$$",
  });

  assertEquals(merged.title, "Custom title");
  assertEquals(merged.description, "Keep me");
  assertEquals(merged.price, 75);
  assertEquals(merged.price_tier, "$$$");
  assertEquals(merged.image_url, "https://example.com/new.jpg");
});

Deno.test("mergeRefreshFromCrawl does not clear image on empty crawl URL", () => {
  const merged = mergeRefreshFromCrawl(existing, {
    title: null,
    description: null,
    image_url: "",
    price: null,
    price_tier: null,
  });

  assertEquals(merged.image_url, "https://example.com/old.jpg");
  assertEquals(merged.price, 30);
  assertEquals(merged.price_tier, "$$");
});

Deno.test("mergeRefreshFromCrawl fills blank title from crawl", () => {
  const merged = mergeRefreshFromCrawl(
    { ...existing, title: "   " },
    {
      title: "Crawled title",
      description: null,
      image_url: null,
      price: null,
      price_tier: null,
    },
  );

  assertEquals(merged.title, "Crawled title");
});
