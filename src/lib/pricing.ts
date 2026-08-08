import type { PriceTier } from "$lib/types";

export const PRICE_TIERS: PriceTier[] = ["$", "$$", "$$$", "$$$$"];

/** Derive a display/filter tier from a numeric price. */
export function priceToTier(
  price: number | null | undefined,
): PriceTier | null {
  if (price == null || Number.isNaN(price) || price < 0) {
    return null;
  }

  if (price <= 25) return "$";
  if (price <= 50) return "$$";
  if (price <= 100) return "$$$";
  return "$$$$";
}

export function parsePrice(value: string | null | undefined): number | null {
  if (!value?.trim()) return null;

  const normalized = value.replace(/[^0-9.,]/g, "").replace(",", ".");
  if (!normalized) return null;

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

const TIER_LABELS: Record<PriceTier, string> = {
  "$": "$ ($0 - $25)",
  "$$": "$$ ($26 - $50)",
  "$$$": "$$$ ($51 - $100)",
  "$$$$": "$$$$ ($101+)",
};

export function tierLabel(tier: PriceTier | null): string {
  if (!tier) return "Unpriced";
  return TIER_LABELS[tier];
}

/** Prefer deriving from price so tier labels stay current in the UI. */
export function displayPriceTier(
  price: number | null | undefined,
): PriceTier | null {
  return priceToTier(price);
}
