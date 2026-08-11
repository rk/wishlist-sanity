export type PriceTier = "$" | "$$" | "$$$" | "$$$$";

export interface Wishlist {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface WishlistItem {
  id: number;
  list_id: number;
  url: string | null;
  how_to_buy: string | null;
  title: string;
  description: string | null;
  image_url: string | null;
  price: number | null;
  price_tier: PriceTier | null;
  notes: string | null;
  weight: number;
  purchased: number;
  purchased_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WishlistItemWithList extends WishlistItem {
  list_slug: string;
  list_name: string;
}

export interface CrawlResult {
  title: string | null;
  description: string | null;
  image_url: string | null;
  price: number | null;
  price_tier: PriceTier | null;
}

export interface ImportItem {
  title: string;
  url: string | null;
  how_to_buy: string | null;
  price: number | null;
  image_url: string | null;
  source: "amazon" | "shop" | "etsy" | "drivethrurpg";
  external_id: string | null;
}

export interface BulkImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export interface PublishStatus {
  ok: boolean;
  summary: string;
  lines: string[];
}

export interface SyncPurchasesResult {
  ok: boolean;
  updated: number;
  skipped: number;
  errors: string[];
}

export type AiChange =
  | {
    kind: "weight";
    itemId: number;
    title: string;
    before: number;
    after: number;
  }
  | {
    kind: "description";
    itemId: number;
    title: string;
    before: string | null;
    after: string;
  };

export interface AiToolCall {
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
  error?: string;
}

export interface AiPlan {
  id: string;
  listId: number;
  instruction: string;
  summary: string;
  changes: AiChange[];
  decisions: string[];
  toolCalls: AiToolCall[];
}
