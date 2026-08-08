import { Hono } from "hono";
import type { PublishedAssets } from "$lib/server/publish/assets";
import type { Wishlist, WishlistItemWithList } from "$lib/types";
import { WishlistPage } from "./components/WishlistPage";

export async function renderWishlistPage(props: {
  lists: Wishlist[];
  items: WishlistItemWithList[];
  builtAt: string;
  assets: PublishedAssets;
}): Promise<string> {
  const app = new Hono();
  app.get("/", (c) => c.html(<WishlistPage {...props} />));

  const response = await app.fetch(new Request("http://localhost/"));
  const html = await response.text();
  return html.startsWith("<!doctype") ? html : `<!doctype html>\n${html}`;
}
