import type { FC } from "hono/jsx";
import { displayPriceTier, tierLabel } from "$lib/pricing";
import type { WishlistItemWithList } from "$lib/types";

export const ItemCard: FC<{ item: WishlistItemWithList }> = ({ item }) => {
  const derivedTier = displayPriceTier(item.price);
  const tier = derivedTier ?? "unpriced";
  const priceText = item.price != null
    ? `$${item.price.toFixed(2)} · ${tierLabel(derivedTier)}`
    : "Unpriced";

  return (
    <article
      class="item-card"
      data-item-id={item.id}
      data-list={item.list_slug}
      data-tier={tier}
    >
      {item.image_url && (
        <img
          class="item-image"
          src={item.image_url}
          alt=""
          loading="lazy"
        />
      )}
      <div class="item-body">
        <p class="item-list">{item.list_name}</p>
        <h2 class="item-title">{item.title}</h2>
        <p class="item-price">{priceText}</p>
        {item.description && (
          <p class="item-description">{item.description}</p>
        )}
        {item.how_to_buy && (
          <p class="item-how">
            <strong>How to buy:</strong> {item.how_to_buy}
          </p>
        )}
        {item.notes && <p class="item-notes">{item.notes}</p>}
        <div class="item-actions">
          {item.url && (
            <a
              class="item-link"
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open ➚
            </a>
          )}
          <button
            type="button"
            class="purchase-button"
            data-item-id={String(item.id)}
            data-item-title={item.title}
          >
            Bought It!
          </button>
        </div>
      </div>
    </article>
  );
};
