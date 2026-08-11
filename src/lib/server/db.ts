import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { priceToTier } from "$lib/pricing";
import { mergeRefreshFromCrawl } from "$lib/refresh-item";
import type {
  BulkImportResult,
  CrawlResult,
  ImportItem,
  PriceTier,
  SyncPurchasesResult,
  Wishlist,
  WishlistItem,
  WishlistItemWithList,
} from "$lib/types";

const DB_PATH = join(process.cwd(), "data", "wishlist.db");

let db: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (!db) {
    mkdirSync(dirname(DB_PATH), { recursive: true });
    db = new DatabaseSync(DB_PATH);
    migrate(db);
  }

  return db;
}

function hasColumn(
  database: DatabaseSync,
  table: string,
  column: string,
): boolean {
  const rows = database.prepare(`PRAGMA table_info(${table})`).all() as {
    name: string;
  }[];

  return rows.some((row) => row.name === column);
}

function migrate(database: DatabaseSync): void {
  database.exec(`
		CREATE TABLE IF NOT EXISTS lists (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			slug TEXT NOT NULL UNIQUE,
			name TEXT NOT NULL,
			description TEXT,
			created_at TEXT NOT NULL DEFAULT (datetime('now'))
		);

		CREATE TABLE IF NOT EXISTS items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
			url TEXT,
			how_to_buy TEXT,
			title TEXT NOT NULL,
			description TEXT,
			image_url TEXT,
			price REAL,
			price_tier TEXT CHECK(price_tier IN ('$', '$$', '$$$', '$$$$')),
			notes TEXT,
			weight INTEGER NOT NULL DEFAULT 0,
			purchased INTEGER NOT NULL DEFAULT 0 CHECK(purchased IN (0, 1)),
			created_at TEXT NOT NULL DEFAULT (datetime('now')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now')),
			CHECK(
				(url IS NOT NULL AND trim(url) != '')
				OR (how_to_buy IS NOT NULL AND trim(how_to_buy) != '')
			)
		);

		CREATE INDEX IF NOT EXISTS idx_items_list_id ON items(list_id);
		CREATE INDEX IF NOT EXISTS idx_items_purchased ON items(purchased);
	`);

  if (!hasColumn(database, "items", "weight")) {
    database.exec(
      "ALTER TABLE items ADD COLUMN weight INTEGER NOT NULL DEFAULT 0",
    );
  }

  if (!hasColumn(database, "items", "purchased_at")) {
    database.exec("ALTER TABLE items ADD COLUMN purchased_at TEXT");
  }
}

function mapList(row: Record<string, unknown>): Wishlist {
  return {
    id: row.id as number,
    slug: row.slug as string,
    name: row.name as string,
    description: (row.description as string | null) ?? null,
    created_at: row.created_at as string,
  };
}

function mapItem(row: Record<string, unknown>): WishlistItem {
  return {
    id: row.id as number,
    list_id: row.list_id as number,
    url: (row.url as string | null) ?? null,
    how_to_buy: (row.how_to_buy as string | null) ?? null,
    title: row.title as string,
    description: (row.description as string | null) ?? null,
    image_url: (row.image_url as string | null) ?? null,
    price: row.price == null ? null : Number(row.price),
    price_tier: (row.price_tier as PriceTier | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    weight: row.weight == null ? 0 : Number(row.weight),
    purchased: row.purchased as number,
    purchased_at: (row.purchased_at as string | null) ?? null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export function listWishlists(): Wishlist[] {
  const rows = getDb().prepare("SELECT * FROM lists ORDER BY name ASC")
    .all() as Record<string, unknown>[];
  return rows.map(mapList);
}

export function getWishlistBySlug(slug: string): Wishlist | null {
  const row = getDb()
    .prepare("SELECT * FROM lists WHERE slug = ?")
    .get(slug) as Record<string, unknown> | undefined;

  return row ? mapList(row) : null;
}

export function createWishlist(input: {
  slug: string;
  name: string;
  description?: string | null;
}): Wishlist {
  getDb()
    .prepare("INSERT INTO lists (slug, name, description) VALUES (?, ?, ?)")
    .run(input.slug, input.name, input.description ?? null);

  const created = getWishlistBySlug(input.slug);
  if (!created) {
    throw new Error("Failed to create wishlist");
  }

  return created;
}

export function updateWishlistDescription(
  id: number,
  description: string | null,
): Wishlist {
  const normalized = description?.trim() || null;

  getDb()
    .prepare("UPDATE lists SET description = ? WHERE id = ?")
    .run(normalized, id);

  const row = getDb()
    .prepare("SELECT * FROM lists WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error("Failed to update wishlist");
  }

  return mapList(row);
}

export function listItemsForWishlist(listId: number): WishlistItem[] {
  const rows = getDb()
    .prepare(
      "SELECT * FROM items WHERE list_id = ? ORDER BY weight ASC, id ASC",
    )
    .all(listId) as Record<string, unknown>[];

  return rows.map(mapItem);
}

export function getItemById(id: number): WishlistItem | null {
  const row = getDb().prepare("SELECT * FROM items WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;

  return row ? mapItem(row) : null;
}

export function listPublishedItems(): WishlistItemWithList[] {
  const rows = getDb()
    .prepare(`
			SELECT items.*, lists.slug AS list_slug, lists.name AS list_name
			FROM items
			INNER JOIN lists ON lists.id = items.list_id
			WHERE items.purchased = 0
			ORDER BY lists.name ASC, items.weight ASC, items.id ASC
		`)
    .all() as Record<string, unknown>[];

  return rows.map((row) => ({
    ...mapItem(row),
    list_slug: row.list_slug as string,
    list_name: row.list_name as string,
  }));
}

export function createItem(input: {
  listId: number;
  title: string;
  price?: number | null;
  url?: string | null;
  howToBuy?: string | null;
  notes?: string | null;
  crawl?: CrawlResult | null;
}): WishlistItem {
  const price = input.price ?? input.crawl?.price ?? null;
  // Stored for queries; admin UI and published site derive tier from price at display time.
  const priceTier = priceToTier(price);

  const result = getDb()
    .prepare(`
			INSERT INTO items (
				list_id, url, how_to_buy, title, description, image_url, price, price_tier, notes
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`)
    .run(
      input.listId,
      input.url ?? null,
      input.howToBuy ?? null,
      input.title,
      input.crawl?.description ?? null,
      input.crawl?.image_url ?? null,
      price,
      priceTier,
      input.notes ?? null,
    );

  const created = getItemById(Number(result.lastInsertRowid));
  if (!created) {
    throw new Error("Failed to create item");
  }

  return created;
}

export function updateItem(
  id: number,
  input: {
    title: string;
    url?: string | null;
    howToBuy?: string | null;
    description?: string | null;
    imageUrl?: string | null;
    price?: number | null;
    notes?: string | null;
    weight?: number;
    purchased?: boolean;
  },
): WishlistItem {
  const url = input.url?.trim() || null;
  const howToBuy = input.howToBuy?.trim() || null;

  if (!url && !howToBuy) {
    throw new Error("An item must have a URL or how-to-buy instructions");
  }

  const price = input.price ?? null;
  const priceTier = priceToTier(price);

  getDb()
    .prepare(`
			UPDATE items SET
				title = ?,
				url = ?,
				how_to_buy = ?,
				description = ?,
				image_url = ?,
				price = ?,
				price_tier = ?,
				notes = ?,
				weight = ?,
				purchased = ?,
				purchased_at = CASE
					WHEN ? = 0 THEN NULL
					WHEN ? = 1 AND purchased = 0 THEN datetime('now')
					ELSE purchased_at
				END,
				updated_at = datetime('now')
			WHERE id = ?
		`)
    .run(
      input.title,
      url,
      howToBuy,
      input.description ?? null,
      input.imageUrl ?? null,
      price,
      priceTier,
      input.notes ?? null,
      input.weight ?? 0,
      input.purchased ? 1 : 0,
      input.purchased ? 1 : 0,
      input.purchased ? 1 : 0,
      id,
    );

  const updated = getItemById(id);
  if (!updated) {
    throw new Error("Failed to update item");
  }

  return updated;
}

export function refreshItemFromCrawl(
  id: number,
  crawl: CrawlResult,
): WishlistItem {
  const existing = getItemById(id);
  if (!existing?.url) {
    throw new Error("Only URL items can be refreshed from crawl");
  }

  const merged = mergeRefreshFromCrawl(existing, crawl);

  getDb()
    .prepare(`
			UPDATE items SET
				title = ?,
				description = ?,
				image_url = ?,
				price = ?,
				price_tier = ?,
				updated_at = datetime('now')
			WHERE id = ?
		`)
    .run(
      merged.title,
      merged.description,
      merged.image_url,
      merged.price,
      merged.price_tier,
      id,
    );

  const updated = getItemById(id);
  if (!updated) {
    throw new Error("Failed to refresh item");
  }

  return updated;
}

export function deleteItem(id: number): void {
  getDb().prepare("DELETE FROM items WHERE id = ?").run(id);
}

function existingUrlsForList(listId: number): Set<string> {
  const rows = getDb()
    .prepare(
      "SELECT url FROM items WHERE list_id = ? AND url IS NOT NULL AND trim(url) != ''",
    )
    .all(listId) as { url: string }[];

  return new Set(rows.map((row) => row.url.trim()));
}

export function bulkCreateItems(
  listId: number,
  items: ImportItem[],
): BulkImportResult {
  const result: BulkImportResult = { imported: 0, skipped: 0, errors: [] };
  const seenUrls = existingUrlsForList(listId);
  const insert = getDb().prepare(`
		INSERT INTO items (
			list_id, url, how_to_buy, title, description, image_url, price, price_tier, notes
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`);

  for (const item of items) {
    const title = item.title?.trim();
    const url = item.url?.trim() || null;
    const howToBuy = item.how_to_buy?.trim() || null;

    if (!title) {
      result.errors.push("Skipped item with empty title");
      continue;
    }

    if (!url && !howToBuy) {
      result.errors.push(`Skipped "${title}": needs a URL or how-to-buy text`);
      continue;
    }

    if (url && seenUrls.has(url)) {
      result.skipped += 1;
      continue;
    }

    const price = item.price ?? null;
    const priceTier = priceToTier(price);

    try {
      insert.run(
        listId,
        url,
        howToBuy,
        title,
        null,
        item.image_url ?? null,
        price,
        priceTier,
        null,
      );

      if (url) seenUrls.add(url);
      result.imported += 1;
    } catch (error) {
      result.errors.push(
        `Failed to import "${title}": ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }

  return result;
}

export function markItemsPurchased(
  updates: { itemId: number; purchasedAt: string }[],
): SyncPurchasesResult {
  const result: SyncPurchasesResult = {
    ok: true,
    updated: 0,
    skipped: 0,
    errors: [],
  };

  const update = getDb().prepare(`
		UPDATE items SET
			purchased = 1,
			purchased_at = ?,
			updated_at = datetime('now')
		WHERE id = ?
	`);

  for (const { itemId, purchasedAt } of updates) {
    const existing = getItemById(itemId);
    if (!existing) {
      result.skipped += 1;
      result.errors.push(`Unknown item id ${itemId}`);
      continue;
    }

    try {
      update.run(purchasedAt, itemId);
      result.updated += 1;
    } catch (error) {
      result.ok = false;
      result.errors.push(
        `Failed to update item ${itemId}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }

  return result;
}

export function bulkUpdateItemFields(
  updates: { id: number; weight?: number; description?: string | null }[],
): void {
  if (updates.length === 0) return;

  const database = getDb();
  const updateWeight = database.prepare(`
    UPDATE items SET weight = ?, updated_at = datetime('now') WHERE id = ?
  `);
  const updateDescription = database.prepare(`
    UPDATE items SET description = ?, updated_at = datetime('now') WHERE id = ?
  `);
  const updateBoth = database.prepare(`
    UPDATE items SET
      weight = ?,
      description = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `);

  database.exec("BEGIN");
  try {
    for (const update of updates) {
      if (update.weight !== undefined && update.description !== undefined) {
        updateBoth.run(update.weight, update.description, update.id);
      } else if (update.weight !== undefined) {
        updateWeight.run(update.weight, update.id);
      } else if (update.description !== undefined) {
        updateDescription.run(update.description, update.id);
      }
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
