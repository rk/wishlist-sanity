import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listPublishedItems, listWishlists } from "$lib/server/db";
import { tierLabel } from "$lib/server/pricing";
import type { PriceTier, WishlistItemWithList } from "$lib/types";

const OUTPUT_DIR = join(process.cwd(), "dist", "site");

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderItem(item: WishlistItemWithList): string {
  const tier = item.price_tier ?? "unpriced";
  const priceText = item.price != null
    ? `$${item.price.toFixed(2)} · ${tierLabel(item.price_tier)}`
    : "Unpriced";

  const image = item.image_url
    ? `<img class="item-image" src="${
      escapeHtml(item.image_url)
    }" alt="" loading="lazy" />`
    : "";

  const link = item.url
    ? `<a class="item-link" href="${
      escapeHtml(item.url)
    }" target="_blank" rel="noopener noreferrer">Open link</a>`
    : "";

  const howToBuy = item.how_to_buy
    ? `<p class="item-how"><strong>How to buy:</strong> ${
      escapeHtml(item.how_to_buy)
    }</p>`
    : "";

  const description = item.description
    ? `<p class="item-description">${escapeHtml(item.description)}</p>`
    : "";

  const notes = item.notes
    ? `<p class="item-notes">${escapeHtml(item.notes)}</p>`
    : "";

  return `
		<article
			class="item-card"
			data-list="${escapeHtml(item.list_slug)}"
			data-tier="${escapeHtml(tier)}"
		>
			${image}
			<div class="item-body">
				<p class="item-list">${escapeHtml(item.list_name)}</p>
				<h2 class="item-title">${escapeHtml(item.title)}</h2>
				<p class="item-price">${escapeHtml(priceText)}</p>
				${description}
				${howToBuy}
				${notes}
				<div class="item-actions">${link}</div>
			</div>
		</article>
	`.trim();
}

function renderStyles(): string {
  return `
:root {
	color-scheme: light;
	--bg: #f4efe6;
	--surface: #fffdf8;
	--ink: #1f1a14;
	--muted: #6d6458;
	--accent: #0f5f55;
	--line: #d8cfc0;
	--shadow: 0 18px 40px rgba(31, 26, 20, 0.08);
}

* {
	box-sizing: border-box;
}

body {
	margin: 0;
	font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, serif;
	background:
		radial-gradient(circle at top, rgba(15, 95, 85, 0.12), transparent 32rem),
		linear-gradient(180deg, #f8f3ea 0%, var(--bg) 100%);
	color: var(--ink);
	line-height: 1.5;
}

.page {
	max-width: 72rem;
	margin: 0 auto;
	padding: 2rem 1.25rem 4rem;
}

.hero {
	margin-bottom: 2rem;
}

.hero h1 {
	margin: 0 0 0.5rem;
	font-size: clamp(2.4rem, 5vw, 4rem);
	line-height: 0.95;
}

.hero p {
	margin: 0;
	max-width: 38rem;
	color: var(--muted);
}

.filters {
	display: grid;
	gap: 1rem;
	margin-bottom: 1.5rem;
	padding: 1rem;
	background: rgba(255, 253, 248, 0.82);
	border: 1px solid var(--line);
	border-radius: 1rem;
	box-shadow: var(--shadow);
}

.filters label {
	display: grid;
	gap: 0.35rem;
	font-size: 0.92rem;
	color: var(--muted);
}

.filters select {
	appearance: none;
	border: 1px solid var(--line);
	border-radius: 0.75rem;
	padding: 0.75rem 0.9rem;
	font: inherit;
	background: var(--surface);
	color: var(--ink);
}

.grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
	gap: 1rem;
}

.item-card {
	display: grid;
	gap: 0.85rem;
	padding: 1rem;
	background: var(--surface);
	border: 1px solid var(--line);
	border-radius: 1rem;
	box-shadow: var(--shadow);
}

.item-card[hidden] {
	display: none;
}

.item-image {
	width: 100%;
	aspect-ratio: 4 / 3;
	object-fit: cover;
	border-radius: 0.75rem;
	background: #ece4d7;
}

.item-list {
	margin: 0;
	font-size: 0.78rem;
	text-transform: uppercase;
	letter-spacing: 0.08em;
	color: var(--accent);
}

.item-title {
	margin: 0.35rem 0 0;
	font-size: 1.25rem;
	line-height: 1.15;
	white-space: pre-wrap;
}

.item-price,
.item-description,
.item-how,
.item-notes {
	margin: 0.5rem 0 0;
	color: var(--muted);
}

.item-link {
	display: inline-flex;
	margin-top: 0.75rem;
	color: var(--accent);
	font-weight: 700;
	text-decoration: none;
}

.empty {
	padding: 2rem;
	text-align: center;
	color: var(--muted);
	border: 1px dashed var(--line);
	border-radius: 1rem;
}

@media (min-width: 48rem) {
	.filters {
		grid-template-columns: 1fr 1fr;
		align-items: end;
	}

	.item-image {
		aspect-ratio: 1 / 1;
	}
}
`.trim();
}

function renderScript(): string {
  return `
(() => {
	const listFilter = document.querySelector('#list-filter');
	const tierFilter = document.querySelector('#tier-filter');
	const cards = [...document.querySelectorAll('.item-card')];
	const empty = document.querySelector('#empty-state');

	function applyFilters() {
		const list = listFilter?.value ?? 'all';
		const tier = tierFilter?.value ?? 'all';
		let visible = 0;

		for (const card of cards) {
			const matchesList = list === 'all' || card.dataset.list === list;
			const matchesTier = tier === 'all' || card.dataset.tier === tier;
			const show = matchesList && matchesTier;
			card.hidden = !show;
			if (show) visible += 1;
		}

		if (empty) {
			empty.hidden = visible !== 0;
		}
	}

	listFilter?.addEventListener('change', applyFilters);
	tierFilter?.addEventListener('change', applyFilters);
	applyFilters();
})();
`.trim();
}

export function buildStaticSite(): { outputDir: string; itemCount: number } {
  const lists = listWishlists();
  const items = listPublishedItems();

  mkdirSync(OUTPUT_DIR, { recursive: true });

  const listOptions = lists
    .map((list) =>
      `<option value="${escapeHtml(list.slug)}">${
        escapeHtml(list.name)
      }</option>`
    )
    .join("\n");

  const tierOptions = (["$", "$$", "$$$", "$$$$", "unpriced"] as const)
    .map((tier) =>
      `<option value="${tier}">${
        escapeHtml(tierLabel(tier === "unpriced" ? null : (tier as PriceTier)))
      }</option>`
    )
    .join("\n");

  const cards = items.map(renderItem).join("\n");
  const emptyState = items.length
    ? '<p id="empty-state" class="empty" hidden>No items match these filters.</p>'
    : '<p class="empty">Nothing published yet.</p>';

  const html = `<!doctype html>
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

		<section class="filters" aria-label="Filters">
			<label>
				List
				<select id="list-filter">
					<option value="all">All lists</option>
					${listOptions}
				</select>
			</label>
			<label>
				Price tier
				<select id="tier-filter">
					<option value="all">Any tier</option>
					${tierOptions}
				</select>
			</label>
		</section>

		<section class="grid" aria-label="Wishlist items">
			${cards}
		</section>
		${emptyState}
	</main>
	<script src="./filters.js"></script>
</body>
</html>`;

  writeFileSync(join(OUTPUT_DIR, "index.html"), html, "utf8");
  writeFileSync(join(OUTPUT_DIR, "styles.css"), renderStyles(), "utf8");
  writeFileSync(join(OUTPUT_DIR, "filters.js"), renderScript(), "utf8");
  writeFileSync(
    join(OUTPUT_DIR, "robots.txt"),
    "User-agent: *\nDisallow: /\n",
    "utf8",
  );

  return { outputDir: OUTPUT_DIR, itemCount: items.length };
}
