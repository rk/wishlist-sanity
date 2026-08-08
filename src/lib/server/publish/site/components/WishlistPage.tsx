import type { FC } from "hono/jsx";
import type { Wishlist, WishlistItemWithList } from "$lib/types";
import { FilterBar } from "./FilterBar";
import { ItemCard } from "./ItemCard";

export const WishlistPage: FC<{
  lists: Wishlist[];
  items: WishlistItemWithList[];
}> = ({ lists, items }) => (
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="robots" content="noindex, nofollow" />
      <title>Wishlist</title>
      <link rel="stylesheet" href="./styles.css" />
    </head>
    <body>
      <main class="page">
        <header class="hero">
          <h1>Wishlist</h1>
          <p>Filter by list or price tier to find something faster.</p>
        </header>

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
      <script src="./filters.js"></script>
    </body>
  </html>
);
