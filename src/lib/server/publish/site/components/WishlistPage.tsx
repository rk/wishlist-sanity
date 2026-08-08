import type { FC } from "hono/jsx";
import type { PublishedAssets } from "$lib/server/publish/assets";
import type { Wishlist, WishlistItemWithList } from "$lib/types";
import { FilterBar } from "./FilterBar";
import { ItemCard } from "./ItemCard";
import { ListDescriptions } from "./ListDescriptions";

export const WishlistPage: FC<{
  lists: Wishlist[];
  items: WishlistItemWithList[];
  builtAt: string;
  assets: PublishedAssets;
}> = ({ lists, items, builtAt, assets }) => (
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="robots" content="noindex, nofollow" />
      <title>Wishlist</title>
      <link rel="stylesheet" href={assets.styles} />
    </head>
    <body>
      <main class="page">
        <header class="hero">
          <h1>Wishlist</h1>
          <p>Filter by list or price tier to find something faster.</p>
          <p class="hero-meta">Last updated {builtAt}</p>
        </header>

        <ListDescriptions lists={lists} />

        <FilterBar lists={lists} />

        <section class="grid" aria-label="Wishlist items">
          {items.map((item) => <ItemCard item={item} />)}
        </section>

        {items.length > 0
          ? (
            <p id="empty-state" class="empty" hidden>
              No items match these filters.
            </p>
          )
          : <p class="empty">Nothing published yet.</p>}
      </main>
      <script src={assets.filters}></script>
      <script src={assets.purchase}></script>
      <script src={assets.purchasesIndicator}></script>
    </body>
  </html>
);
