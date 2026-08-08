import { assertEquals } from "@std/assert";
import { crc32, hashedAssetFilename } from "./asset-hash.ts";

Deno.test("crc32 matches known value for hello", () => {
  assertEquals(crc32("hello"), 0x3610a686);
});

Deno.test("hashedAssetFilename embeds crc32 in filename", () => {
  assertEquals(
    hashedAssetFilename("styles", ".css", "body { color: red; }"),
    "styles.8fd4af81.css",
  );
});
