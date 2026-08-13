# MTG Propagate

One collection in. Import files for **Moxfield**, **Archidekt**, **ManaBox**, **TappedOut**, and **Deckbox** out — plus a universal MTGA-format text export and deep-links to **EDHREC** commander pages.

Card data comes from [Scryfall](https://scryfall.com/), with an optional in-memory bulk cache so name-only lookups are instant after the first warmup.

## Requirements

- Node.js 18.17 or newer (tested on Node 25)
- npm 9+

## Setup

```bash
git clone git@github.com:Gage77/MTGPropogate.git
cd MTGPropogate
npm install
npm run dev
```

Then open http://localhost:3000.

## Usage

1. **Paste** a decklist / collection into the textarea, or **drop** a `.csv`/`.txt` file on the upload zone.
2. Optional: switch the printing mode from **latest printing** (Scryfall default) to **cheapest USD** for name-only entries.
3. Click **Look up on Scryfall**. Cards are parsed client-side, chunked into 500-card batches, and resolved with a live progress bar.
4. Review the collection in the preview table (hover any row for a large card image).
5. Click **Download** on any destination card to save its import file.

### Warming the bulk cache

Click **Warm up Scryfall bulk cache** in the header once. This downloads Scryfall's oracle-cards bulk data (~84 MB after slimming), stores it under `.cache/scryfall/`, and holds it in memory for the process. Subsequent name-only lookups skip the API entirely. The manifest is checked on each warmup; a new download only happens when Scryfall's `updated_at` changes.

### Supported input formats

- **MTGA / MTGO text** — `1 Sol Ring (C21) 263`, `4x Lightning Bolt`, optional `*F*` / `*E*` foil markers
- **CSV** — auto-detects columns via aliases: `count`/`qty`/`quantity`, `name`/`card`, `set`/`edition`, `collector number`/`number`, `foil`/`finish`, `condition`, `language`, `section`
- **Deck sections** — headers like `Deck`, `Mainboard`, `Sideboard`, `Commander`, `Companion`, `Maybeboard`, plus line prefixes like `SB:` / `CMDR:`

Up to 100,000 entries per upload.

### Supported exports

| Destination | Format | Notes |
| --- | --- | --- |
| Moxfield | CSV | 13-column collection format |
| Archidekt | CSV | Set Code + Collector Number for exact printings |
| ManaBox | CSV | Includes Scryfall ID for exact printing matches |
| TappedOut | TXT | `1x Name [SET]` with `Sideboard:` divider |
| Deckbox | CSV | Full set names in Edition column |
| Universal | TXT | MTGA/MTGO format with section headers |
| EDHREC | (deep-link) | Aggregator — not an import target; the panel links to each legendary creature's recommendation page |

## Scripts

- `npm run dev` — Next.js dev server with Turbopack on port 3000
- `npm run build` — production build
- `npm run start` — run the production build
- `npm run typecheck` — `tsc --noEmit`

## Architecture

- **`src/app/page.tsx`** — client-side orchestrator: parses input, chunks it, streams progress, renders results.
- **`src/lib/parsers.ts`** — pure TS parser (text + CSV auto-detect, section headers, duplicate merging).
- **`src/lib/resolveClient.ts`** — chunk orchestrator (`AbortController`, progress callbacks, partial-result preservation on error).
- **`src/app/api/resolve/route.ts`** — server endpoint that takes `ParsedEntry[]` (≤ 2000 per call) and returns `ResolvedEntry[]`.
- **`src/lib/scryfall.ts`** — Scryfall client. Serialized 150ms throttle; `Retry-After`-aware 429/5xx retry with exponential backoff (5 attempts, 16s cap); batches name/set+collector lookups through `/cards/collection` (75 identifiers per POST).
- **`src/lib/scryfallBulk.ts`** — bulk cache. Reads Scryfall's `/bulk-data/oracle-cards` manifest, downloads the JSONL (gzip), slims fields, indexes by primary name with a face-name fallback so DFC lookups still work without hijacking main-name matches.
- **`src/lib/exporters.ts`** — one function per destination; consistent CSV escaping; section-aware for TappedOut and universal text.
- **`src/app/api/bulk/route.ts`** — bulk cache status (`GET`) and warmup (`POST`).
- **`src/app/api/export/[target]/route.ts`** — download endpoints for each destination.

## Notes and caveats

- **Format column headers** were assembled from public documentation and prior CSV samples. If any destination rejects an import, grab a real export from that site and diff the header row against the corresponding `to*` function in `src/lib/exporters.ts`.
- **EDHREC** does not accept collection or deck uploads — the panel deep-links to commander recommendation pages instead. Your decks will show up on EDHREC once they're imported into Moxfield or Archidekt (which feed EDHREC's aggregation).
- The Scryfall bulk cache and card lookups live in memory in the Node process; deploying to a serverless target with cold starts will re-download on the first request. For hosted use, prefer a long-lived Node server.
