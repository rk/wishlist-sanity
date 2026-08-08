import type { Client } from "basic-ftp";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { markItemsPurchased } from "$lib/server/db";
import { downloadRemoteFile } from "$lib/server/publish/ftp";
import type { SyncPurchasesResult } from "$lib/types";

const REMOTE_LOG = "purchases.jsonl";
const LOCAL_LOG = join(process.cwd(), "data", "purchases.remote.jsonl");

interface PurchaseRecord {
  purchased_at: string;
  ip?: string;
  item_id: number;
  title?: string;
}

export interface SyncPurchasesOutput extends SyncPurchasesResult {
  summary: string;
  lines: string[];
}

function parsePurchaseLog(content: string): {
  records: PurchaseRecord[];
  errors: string[];
} {
  const records: PurchaseRecord[] = [];
  const errors: string[] = [];

  for (const [index, line] of content.split("\n").entries()) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    try {
      const parsed = JSON.parse(trimmed) as Partial<PurchaseRecord>;
      const itemId = Number(parsed.item_id);
      const purchasedAt = typeof parsed.purchased_at === "string"
        ? parsed.purchased_at.trim()
        : "";

      if (!Number.isInteger(itemId) || itemId < 1 || !purchasedAt) {
        errors.push(`Line ${index + 1}: missing item_id or purchased_at`);
        continue;
      }

      records.push({
        purchased_at: purchasedAt,
        ip: parsed.ip,
        item_id: itemId,
        title: parsed.title,
      });
    } catch {
      errors.push(`Line ${index + 1}: invalid JSON`);
    }
  }

  return { records, errors };
}

function latestByItemId(records: PurchaseRecord[]): Map<number, string> {
  const latest = new Map<number, string>();

  for (const record of records) {
    const existing = latest.get(record.item_id);
    if (!existing || record.purchased_at > existing) {
      latest.set(record.item_id, record.purchased_at);
    }
  }

  return latest;
}

export async function syncPurchases(
  onLog?: (line: string) => void,
  existingClient?: Client,
): Promise<SyncPurchasesOutput> {
  const lines: string[] = [];
  const log = (line: string) => {
    lines.push(line);
    onLog?.(line);
  };

  log("=== Sync purchases ===");

  try {
    log(`Downloading ${REMOTE_LOG}...`);
    const downloaded = await downloadRemoteFile(
      REMOTE_LOG,
      LOCAL_LOG,
      log,
      existingClient,
    );
    if (!downloaded) {
      const summary = "No remote purchases.jsonl found yet.";
      log(summary);
      return {
        ok: true,
        updated: 0,
        skipped: 0,
        errors: [],
        summary,
        lines,
      };
    }

    const content = readFileSync(LOCAL_LOG, "utf8");
    const { records, errors: parseErrors } = parsePurchaseLog(content);
    parseErrors.forEach((error) => log(`WARN: ${error}`));

    const latest = latestByItemId(records);
    log(`Parsed ${records.length} record(s), ${latest.size} unique item(s).`);

    if (latest.size === 0) {
      const summary = "Remote purchase log is empty.";
      log(summary);
      return {
        ok: true,
        updated: 0,
        skipped: 0,
        errors: parseErrors,
        summary,
        lines,
      };
    }

    const result = markItemsPurchased(
      [...latest.entries()].map(([itemId, purchasedAt]) => ({
        itemId,
        purchasedAt,
      })),
    );

    for (const error of result.errors) {
      log(`WARN: ${error}`);
    }

    const summary = result.updated > 0
      ? `Marked ${result.updated} item(s) as purchased from remote log.`
      : "No items were updated from remote log.";

    log(summary);

    return {
      ...result,
      errors: [...parseErrors, ...result.errors],
      summary,
      lines,
    };
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Purchase sync failed.";
    log(`ERROR: ${message}`);
    if (error instanceof Error && error.stack) {
      log(error.stack);
    }

    return {
      ok: false,
      updated: 0,
      skipped: 0,
      errors: [message],
      summary: message,
      lines,
    };
  }
}
