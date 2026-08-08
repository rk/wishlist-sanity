import type { FC } from "hono/jsx";
import { tierLabel } from "$lib/server/pricing";
import type { PriceTier, Wishlist } from "$lib/types";

const TIER_VALUES = ["$", "$$", "$$$", "$$$$", "unpriced"] as const;

export const FilterBar: FC<{ lists: Wishlist[] }> = ({ lists }) => (
  <section class="filters" aria-label="Filters">
    <label>
      List
      <select id="list-filter">
        {lists.map((list, index) => (
          <option value={list.slug} selected={index === 0 || undefined}>
            {list.name}
          </option>
        ))}
      </select>
    </label>
    <label>
      Price tier
      <select id="tier-filter">
        <option value="all">Any tier</option>
        {TIER_VALUES.map((tier) => (
          <option value={tier}>
            {tierLabel(tier === "unpriced" ? null : (tier as PriceTier))}
          </option>
        ))}
      </select>
    </label>
    <label class="filter-toggle">
      Indicate Purchases
      <input type="checkbox" id="indicate-purchases" />
    </label>
  </section>
);
