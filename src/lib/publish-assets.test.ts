import { assertEquals } from "@std/assert";
import {
  buildPublishKeepFilenames,
  isStalePublishedAsset,
} from "./server/publish/assets.ts";

Deno.test("buildPublishKeepFilenames includes static files and current assets", () => {
  const keep = buildPublishKeepFilenames({
    styles: "./styles.abc12345.css",
    filters: "./filters.def67890.js",
    purchase: "./purchase.11111111.js",
    purchasesIndicator: "./purchases-indicator.22222222.js",
  });

  assertEquals(keep.has("index.html"), true);
  assertEquals(keep.has("robots.txt"), true);
  assertEquals(keep.has("purchase.php"), true);
  assertEquals(keep.has("styles.abc12345.css"), true);
  assertEquals(keep.has("styles.deadbeef.css"), false);
});

Deno.test("isStalePublishedAsset removes legacy and stale hashed assets only", () => {
  const keep = buildPublishKeepFilenames({
    styles: "./styles.abc12345.css",
    filters: "./filters.def67890.js",
    purchase: "./purchase.11111111.js",
    purchasesIndicator: "./purchases-indicator.22222222.js",
  });

  assertEquals(isStalePublishedAsset("styles.css", keep), true);
  assertEquals(isStalePublishedAsset("styles.deadbeef.css", keep), true);
  assertEquals(isStalePublishedAsset("styles.old.css", keep), true);
  assertEquals(isStalePublishedAsset("styles.abc12345.css", keep), false);
  assertEquals(isStalePublishedAsset("purchases.jsonl", keep), false);
  assertEquals(isStalePublishedAsset("index.html", keep), false);
});
