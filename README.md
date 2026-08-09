# Wishlist Sanity

A localhost wishlist admin for people who hate the tedium of managing wishlists.
Paste links, crawl Open Graph metadata and pricing, store everything in local
SQLite, and publish a filterable static site over FTP.

Built with **Deno** and **SvelteKit**. No auth — this is a local-only tool.

## Product spec

### Purpose

Cut the busywork out of wishlist maintenance:

1. Drop a link into the admin app
2. The app crawls Open Graph metadata and attempts to detect price
3. Everything is stored locally in SQLite
4. A **Publish** action compiles a static site and uploads it via FTP

### Lists

- Support **multiple named lists** (different people, occasions, or “users”)
- No authentication — the admin app is meant to run on localhost only
- Lists **cannot be deleted** from the admin UI (only individual items can be removed)
- Each list has an optional **description** editable on its manage page; on the published site it
  appears above the filters as a speech bubble from 🤵🏼‍♂️ when that list is selected

### Items

Each wishlist item is one of:

| Type                 | Fields                                           | Behavior                                                                  |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| **URL item**         | Full URL (+ optional notes)                      | Crawls `og:title`, `og:description`, `og:image`, and common price signals |
| **Instruction item** | Title + how-to-buy text (+ optional price/notes) | No URL required — for gifts bought in person, custom orders, etc.         |

**Add item form:** paste a **full URL** (including `https://`) **or** leave the URL blank and fill in title, price, and how-to-buy. With a URL, only the link is required; other fields are optional. Without a URL, title, price, and how-to-buy are all required. The URL field uses `type=url` so the browser validates a complete URL.

**Refresh from URL** (URL items only) re-crawls metadata and merges into the existing row: custom title and description are kept; price updates when the crawl finds one; the image is only replaced when the crawl returns a non-empty image URL (an empty crawl result does not clear a stored image).

An item must have a URL **or** how-to-buy instructions (or both).

Purchased items are hidden from the published site.

### Price tiers

Numeric price maps to a tier label:

| Tier   | Price |
| ------ | ----- |
| `$`    | ≤ $25 |
| `$$`   | ≤ $50 |
| `$$$`  | $51 – $100 |
| `$$$$` | > $100 |

Price can be set manually when crawling fails or for instruction-only items.

The `price_tier` column is still written on create, edit, and refresh, but **admin and published UIs derive the tier label from numeric `price` at display time** so breakpoint changes apply without a migration.

### Published static site

Publishing:

1. Reads all **unpurchased** items from SQLite
2. Writes a self-contained static site to `dist/site/` (CSS/JS filenames include a CRC32
   checksum for cache busting, e.g. `styles.fe507445.css`; stale hashed assets are removed
   locally and on FTP before each publish)
3. Uploads the site via FTP using credentials from `.env`

The public site includes:

- **Filter by list** — one list shown at a time (defaults to the first list); switch via the
  dropdown or `?list=<slug>` in the URL
- **Filter by price tier** — `$`, `$$`, `$$$`, `$$$$`, or unpriced
- Item cards with title, image, tier, outbound link (if any), how-to-buy text
  (if any), and notes
- **I Bought This** on each card — posts to `purchase.php` on the live host
- **Indicate Purchases** (off by default) — loads `purchases.jsonl` and highlights bought items on
  the live site without hiding them until the next publish

Search engines are blocked:

- `<meta name="robots" content="noindex, nofollow">` on every page
- `robots.txt` with `Disallow: /`

### Purchase tracking (live site + admin sync)

The published site includes `purchase.php` (PHP **8.5+** required on the host). When a visitor
clicks **I Bought This**, the handler appends one JSON line to `purchases.jsonl` on the server:

```json
{"purchased_at":"2026-08-08T12:34:56+00:00","ip":"203.0.113.4","item_id":42,"title":"LEGO set"}
```

That log stays on the remote host — it is **not** overwritten when you publish static files.

In the admin app:

- **Sync Purchases** (home page) downloads `purchases.jsonl` via FTP and marks matching items as
  purchased locally, storing `purchased_at`
- **Publish all lists** runs the same sync automatically before building/uploading, so the next
  published site omits newly purchased items

Anyone who can open the live site URL can mark items purchased (no auth token in v1).

### Data storage

- SQLite database: `data/wishlist.db` (created automatically, gitignored)

## Requirements

- [Deno](https://deno.com/) **2.9+** (`deno --version`)

## Setup

```sh
git clone <this-repo>
cd wishlist-sanity
deno install
cp .env.example .env
# Edit .env with your FTP credentials
```

## Development

Start the localhost admin app:

```sh
deno task dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

Other tasks:

```sh
deno task build      # Build the SvelteKit app
deno task preview    # Preview the built app
deno task fmt        # Format code (including Svelte via Deno)
deno task lint       # Lint TypeScript
deno task check      # Svelte/TS type check
deno task test       # Unit tests (pricing, search, refresh merge, add form, AI plans)
```

## Publish

From the admin UI, use **Preview site** to open the generated static site in a new tab, **Sync
Purchases** to pull remote purchase records from FTP, or **Publish all lists** on the home page /
**Publish site** on a list page to sync, build, and upload via FTP.

Or from the CLI (requires `.env`):

```sh
deno task publish          # Build static site + FTP upload
deno task publish:build    # Build static site only (output in dist/site/)
deno task ai:check         # Verify local Ollama connectivity and model install
```

### FTP environment variables

| Variable          | Description      | Default  |
| ----------------- | ---------------- | -------- |
| `FTP_HOST`        | FTP host         | required |
| `FTP_PORT`        | FTP port         | `21`     |
| `FTP_USER`        | FTP username     | required |
| `FTP_PASSWORD`    | FTP password     | required |
| `FTP_REMOTE_PATH` | Remote directory | `/`      |
| `FTP_SECURE`      | Use FTPS         | `false`  |

### Import extension environment variables

| Variable               | Description                                      | Default                  |
| ---------------------- | ------------------------------------------------ | ------------------------ |
| `IMPORT_EXTENSION_ID`  | Extension ID from `brave://extensions`           | optional (see below)     |
| `IMPORT_API_TOKEN`     | Bearer token the extension must send             | optional                 |
| `IMPORT_API_ORIGIN`    | Shown in admin UI; default API URL for extension | `http://localhost:5173`  |

### Ollama environment variables

| Variable         | Description                         | Default                    |
| ---------------- | ----------------------------------- | -------------------------- |
| `OLLAMA_HOST`    | Ollama API base URL                 | `http://127.0.0.1:11434`   |
| `OLLAMA_MODEL`   | Exact model tag to prefer for chat / tools; falls back to any installed `ministral:*` variant | `ministral-3:8b` |
| `OLLAMA_ENABLED` | Set to `false` to disable AI features | `true`                   |

When `IMPORT_EXTENSION_ID` is set, only that extension origin may call the import API. When unset, any `chrome-extension://` origin is allowed (convenient for first-time setup).

## Local AI (Ollama)

Optional local LLM support for short admin instructions — not a chat UI. You give one instruction, preview proposed changes, then **Apply** or **Discard**. **Undo** restores the previous values after an apply.

### Setup

1. Install [Ollama](https://ollama.com/download)
2. Set `OLLAMA_MODEL` in `.env` to your exact tag (for example `ministral-3:3b`), then pull it: `ollama pull ministral-3:3b`. If that exact tag is missing, any installed `ministral:*` model is used instead.
3. Use Ollama **0.13.4+** for reliable Ministral tool calling
4. Start the admin app: `deno task dev` — the home page shows Ollama status

Verify connectivity:

```sh
deno task ai:check
```

### Features

- **List page — Quick instruction:** e.g. “promote all tea things”, “demote expensive items”. The model chains tools (`search_items`, `propose_weight_changes`, etc.) and shows a preview before anything is saved.
- **Item edit page — Improve description:** rewrites the visitor-facing description from title, notes, existing text, and product image (when `image_url` is set). You still click **Save changes** to persist, or revert the textarea manually.

Search tools understand the same query syntax as the list filter: fuzzy text, `tier:$$`, and `NOT` exclusions.

### Troubleshooting

| Problem | Fix |
| ------- | --- |
| Home page shows “Not running” | Start the Ollama app / daemon |
| “Run `ollama pull …`” | Pull the model named in `OLLAMA_MODEL` |
| Tool calling errors | Upgrade Ollama to 0.13.4+; try `abb-decide/ministral-3-tools` as a fallback model |
| Undo missing after restart | Plans are in-memory for localhost use — undo is session-local |
| Improve description fails on image | Ollama needs base64 image bytes, not a URL; the server fetches `image_url` first. If fetch fails, it falls back to title/text only |

## Import via browser extension

Bulk import from **Amazon wishlists**, **Shop.app Saved**, **Etsy listings**, and **DriveThruRPG product pages** is extension-only. The admin app does not fetch those URLs server-side for bulk import, and Shop Saved has no public URL to paste.

### Prerequisites

1. Wishlist Sanity dev server running: `deno task dev`
2. At least one list created in the admin UI
3. [Brave](https://brave.com/) (or Chrome) with the extension loaded unpacked

### Install the extension (Brave)

1. Open `brave://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `extension/` folder in this repo
4. Copy the extension **ID** shown on the card
5. Add it to `.env` as `IMPORT_EXTENSION_ID=...` and restart `deno task dev`

Optional: set `IMPORT_API_TOKEN` in `.env` and enter the same value in the extension **Settings** page.

### Configure the extension

1. Click the extension icon → **Settings** (or right-click the extension → Options)
2. Set **API base URL** to your dev server (default `http://localhost:5173`)
3. If you use `IMPORT_API_TOKEN`, paste the token there

### Import flow

**Quick save (context menu):** Right-click on a supported product page (or a product link) → **Save to Wishlist** → pick a list. The extension icon shows ✓ on success.

**Bulk import (popup):**

1. Open a supported page while logged in:
   - Amazon wishlist (`/hz/wishlist/...` or legacy `/gp/registry/wishlist/...`) — public or private
   - Shop.app **Saved** or collection views
   - Etsy search, favorites, or a single listing page
   - DriveThruRPG browse/search or a single product page
   - Optional: single Amazon, Shop, Etsy, or DriveThruRPG product page
2. Click the **Wishlist Sanity Import** extension icon
3. Choose a **target list** from the dropdown (last choice is remembered)
4. Confirm the detected item count, then click **Import to [list]**
5. The popup shows how many items were imported vs skipped as duplicates

Amazon wishlists scroll the page to load lazy-loaded items before extracting.

### Supported pages

| Page                         | Action                                      |
| ---------------------------- | ------------------------------------------- |
| Amazon wishlist (`/hz/wishlist/...`, `/gp/registry/wishlist/...`) | Import all visible items                    |
| Shop.app Saved / collections | Import all visible product links            |
| Etsy search / favorites      | Import all visible listing links            |
| Amazon product page          | Import single item (popup or context menu)    |
| Shop.app product page        | Import single item (popup or context menu)    |
| Etsy listing page            | Import single item (popup or context menu)    |
| DriveThruRPG product page    | Import single item (popup or context menu)    |
| DriveThruRPG browse/search   | Import all visible product links            |

### Troubleshooting

| Problem | Fix |
| ------- | --- |
| “Cannot reach Wishlist Sanity” | Start `deno task dev`; check API URL in extension settings |
| CORS / origin rejected | Set `IMPORT_EXTENSION_ID` to match the ID in `brave://extensions` |
| “Content script unavailable” | Reload the tab after installing or updating the extension |
| 401 Unauthorized | Set matching token in `.env` and extension settings |
| Duplicate items skipped | Expected — import dedupes by list + URL |

## Project layout

```
src/
  lib/server/     # SQLite, crawl, publish, import API (server-only)
  routes/         # SvelteKit admin UI + /api/lists import endpoints
extension/        # Chrome MV3 import extension (load unpacked in Brave)
data/             # Local SQLite (gitignored)
dist/site/        # Generated static publish output (gitignored)
scripts/          # CLI publish helpers
```

## Deno notes

This project follows [deno.com/agents.md](https://deno.com/agents.md):

- Dependencies live in `package.json`; Deno reads them via `deno install`
- Tasks are defined in `deno.json`
- `deno.lock` is committed for reproducible installs

Optional: install Deno agent skills locally:

```sh
dx skills add denoland/skills --skill deno
```
