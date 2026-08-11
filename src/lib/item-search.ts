import { displayPriceTier } from "$lib/pricing";
import type { PriceTier } from "$lib/types";

export type ItemSearchTier = PriceTier | "unpriced";

export interface ItemSearchFields {
  title: string;
  description?: string | null;
  notes?: string | null;
  price?: number | null;
}

export interface ParsedItemQuery {
  textQuery: string;
  excludeTerms: string[];
  tiers: ItemSearchTier[];
}

const TIER_TOKEN =
  /\btier:(\$\$\$\$|\$\$\$|\$\$|\$|unpriced)(?=\s|$)/gi;

function parseTierToken(token: string): ItemSearchTier {
  if (token.toLowerCase() === "unpriced") {
    return "unpriced";
  }
  return token as PriceTier;
}

export function parseItemQuery(query: string): ParsedItemQuery {
  const normalized = query.trim();
  if (!normalized) {
    return { textQuery: "", excludeTerms: [], tiers: [] };
  }

  const segments = normalized.split(/\bNOT\b/i).map((part) => part.trim());
  const includePart = segments[0] ?? "";
  const excludeTerms = segments.slice(1).filter(Boolean);

  const tiers: ItemSearchTier[] = [];
  for (const match of includePart.matchAll(TIER_TOKEN)) {
    tiers.push(parseTierToken(match[1]));
  }

  const textQuery = includePart.replace(TIER_TOKEN, " ").replace(/\s+/g, " ").trim();

  return { textQuery, excludeTerms, tiers };
}

/** Ignore instructional noise so models can pass near-raw user text as a query. */
const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "all",
  "the",
  "to",
  "for",
  "of",
  "in",
  "on",
  "with",
  "please",
  "promote",
  "promoted",
  "demote",
  "demoted",
  "set",
  "weight",
  "weights",
  "thing",
  "things",
  "item",
  "items",
  "change",
  "changes",
  "update",
  "updates",
  "make",
  "move",
  "put",
  "give",
  "find",
  "search",
]);

function isNoiseToken(token: string): boolean {
  const lower = token.toLowerCase();
  if (STOP_WORDS.has(lower)) {
    return true;
  }
  // Weight targets / bare numbers: -5, 10, 0
  if (/^-?\d+$/.test(token)) {
    return true;
  }
  return false;
}

/**
 * True when `term` is a case-insensitive substring, or a fuzzy subsequence
 * whose matched span stays near the term length (avoids "dice" matching
 * across unrelated words like DriveThruRPG … Certificate).
 */
function textContainsTerm(haystack: string, term: string): boolean {
  const normalizedTerm = term.trim();
  if (!normalizedTerm) {
    return true;
  }

  const lowerHaystack = haystack.toLowerCase();
  const lowerTerm = normalizedTerm.toLowerCase();

  if (lowerHaystack.includes(lowerTerm)) {
    return true;
  }

  return hasBoundedFuzzyMatch(lowerHaystack, lowerTerm);
}

function hasBoundedFuzzyMatch(haystack: string, term: string): boolean {
  if (term.length < 2) {
    return false;
  }

  const maxSpan = Math.max(term.length * 4, term.length + 6);
  const h = [...haystack];
  const t = [...term];

  for (let start = 0; start < h.length; start += 1) {
    if (h[start] !== t[0]) {
      continue;
    }

    let termIndex = 0;
    for (let i = start; i < h.length && i - start < maxSpan; i += 1) {
      if (h[i] !== t[termIndex]) {
        continue;
      }
      termIndex += 1;
      if (termIndex === t.length) {
        return true;
      }
    }
  }

  return false;
}

function buildTextMatcher(term: string): (text: string) => boolean {
  const normalizedTerm = term.trim();
  if (!normalizedTerm) {
    return () => true;
  }

  return (text: string) => textContainsTerm(text, normalizedTerm);
}

function searchableText(fields: ItemSearchFields): string {
  return [fields.title, fields.description, fields.notes]
    .filter((value): value is string => Boolean(value?.trim()))
    .join(" ");
}

function splitOrAlternatives(text: string): string[] {
  return text
    .split(/\bor\b|\|/i)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function segmentMatches(haystack: string, segment: string): boolean {
  const tokens = segment
    .split(/\s+/)
    .filter((token) => token && !isNoiseToken(token));

  if (tokens.length === 0) {
    return true;
  }

  return tokens.every((token) => buildTextMatcher(token)(haystack));
}

function textMatchesFields(
  fields: ItemSearchFields,
  term: string,
): boolean {
  const normalizedTerm = term.trim();
  if (!normalizedTerm) {
    return true;
  }

  const haystack = searchableText(fields);
  const alternatives = splitOrAlternatives(normalizedTerm);

  if (alternatives.length <= 1) {
    return segmentMatches(haystack, normalizedTerm);
  }

  return alternatives.some((alternative) => segmentMatches(haystack, alternative));
}

function matchesTierFilter(
  fields: ItemSearchFields,
  tiers: ItemSearchTier[],
): boolean {
  if (tiers.length === 0) {
    return true;
  }

  const itemTier = displayPriceTier(fields.price);
  return tiers.some((tier) =>
    tier === "unpriced" ? itemTier === null : itemTier === tier
  );
}

export function itemMatchesQuery(
  fields: ItemSearchFields,
  query: string,
): boolean {
  const parsed = parseItemQuery(query);

  if (
    !parsed.textQuery &&
    parsed.excludeTerms.length === 0 &&
    parsed.tiers.length === 0
  ) {
    return true;
  }

  if (!matchesTierFilter(fields, parsed.tiers)) {
    return false;
  }

  if (parsed.textQuery && !textMatchesFields(fields, parsed.textQuery)) {
    return false;
  }

  for (const excludeTerm of parsed.excludeTerms) {
    if (textMatchesFields(fields, excludeTerm)) {
      return false;
    }
  }

  return true;
}

/** Match a single title string; ignores tier tokens without a price field. */
export function buildItemSearchMatcher(
  query: string,
): (title: string) => boolean {
  return (title: string) =>
    itemMatchesQuery({ title, description: null, notes: null, price: null }, query);
}
