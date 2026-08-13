import type { ParsedEntry, PrintingMode, ScryfallCard } from "./types";
import { lookupByName as bulkLookup } from "./scryfallBulk";

const SCRYFALL_BASE = "https://api.scryfall.com";
const USER_AGENT = "MTGPropagate/0.1 (github.com/local)";
const ACCEPT = "application/json;q=0.9,*/*;q=0.8";

const MIN_INTERVAL_MS = 150;
const MAX_RETRIES = 5;
const MAX_BACKOFF_MS = 16_000;
let lastRequest = 0;
let throttleTail: Promise<void> = Promise.resolve();

function throttle(): Promise<void> {
  const next = throttleTail.then(async () => {
    const elapsed = Date.now() - lastRequest;
    if (elapsed < MIN_INTERVAL_MS) {
      await new Promise((r) => setTimeout(r, MIN_INTERVAL_MS - elapsed));
    }
    lastRequest = Date.now();
  });
  throttleTail = next.catch(() => {});
  return next;
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds) * 1000;
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return null;
}

async function fetchScryfall(
  url: string,
  init?: RequestInit
): Promise<Response> {
  const requestInit: RequestInit = {
    ...init,
    headers: {
      "User-Agent": USER_AGENT,
      Accept: ACCEPT,
      ...(init?.headers ?? {}),
    },
  };
  let attempt = 0;
  while (true) {
    await throttle();
    const res = await fetch(url, requestInit);
    if (res.status !== 429 && res.status < 500) return res;
    if (attempt >= MAX_RETRIES) return res;
    const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
    const backoff = retryAfter ?? Math.min(MAX_BACKOFF_MS, 500 * 2 ** attempt);
    await res.body?.cancel().catch(() => {});
    await new Promise((r) => setTimeout(r, backoff));
    attempt++;
  }
}

async function scryfallJson<T>(path: string): Promise<T> {
  const res = await fetchScryfall(`${SCRYFALL_BASE}${path}`);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Scryfall ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

const cache = new Map<string, ScryfallCard>();

function keyFor(entry: ParsedEntry, mode: PrintingMode): string {
  const parts = [entry.name.toLowerCase(), `m=${mode}`];
  if (entry.setCode) parts.push(`s=${entry.setCode.toLowerCase()}`);
  if (entry.collectorNumber) parts.push(`n=${entry.collectorNumber}`);
  return parts.join("|");
}

type SearchResponse = {
  data: ScryfallCard[];
  total_cards?: number;
};

async function findCheapestPrinting(name: string): Promise<ScryfallCard | undefined> {
  const q = new URLSearchParams({
    q: `!"${name}" lang:en game:paper usd>=0.01 -is:promo -is:oversized`,
    order: "usd",
    dir: "asc",
    unique: "prints",
  });
  try {
    const res = await scryfallJson<SearchResponse>(`/cards/search?${q.toString()}`);
    return res.data?.[0];
  } catch {
    return undefined;
  }
}

async function resolveOne(
  entry: ParsedEntry,
  mode: PrintingMode
): Promise<{ card?: ScryfallCard; error?: string }> {
  if (entry.setCode && entry.collectorNumber) {
    try {
      const card = await scryfallJson<ScryfallCard>(
        `/cards/${encodeURIComponent(entry.setCode.toLowerCase())}/${encodeURIComponent(
          entry.collectorNumber
        )}`
      );
      return { card };
    } catch (err) {
      return { error: (err as Error).message };
    }
  }

  if (mode === "cheapest") {
    const cheapest = await findCheapestPrinting(entry.name);
    if (cheapest) return { card: cheapest };
  }

  const bulk = await bulkLookup(entry.name);
  if (bulk) return { card: bulk };

  try {
    const q = new URLSearchParams({ exact: entry.name });
    const card = await scryfallJson<ScryfallCard>(`/cards/named?${q.toString()}`);
    return { card };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export async function resolveCards(
  entries: ParsedEntry[],
  mode: PrintingMode = "default"
): Promise<Array<{ input: ParsedEntry; card?: ScryfallCard; error?: string }>> {
  const results = new Array<{
    input: ParsedEntry;
    card?: ScryfallCard;
    error?: string;
  }>(entries.length);

  type PendingCollection = {
    idx: number;
    identifier: { set: string; collector_number: string } | { name: string };
  };
  const pendingBatch: PendingCollection[] = [];
  const pendingIndividual: Array<{ idx: number }> = [];

  await Promise.all(
    entries.map(async (entry, idx) => {
      const key = keyFor(entry, mode);
      const cached = cache.get(key);
      if (cached) {
        results[idx] = { input: entry, card: cached };
        return;
      }
      if (mode === "cheapest" && !entry.setCode) {
        pendingIndividual.push({ idx });
        return;
      }
      if (!entry.setCode || !entry.collectorNumber) {
        const bulk = await bulkLookup(entry.name);
        if (bulk) {
          cache.set(key, bulk);
          results[idx] = { input: entry, card: bulk };
          return;
        }
      }
      if (entry.setCode && entry.collectorNumber) {
        pendingBatch.push({
          idx,
          identifier: {
            set: entry.setCode.toLowerCase(),
            collector_number: entry.collectorNumber,
          },
        });
      } else {
        pendingBatch.push({ idx, identifier: { name: entry.name } });
      }
    })
  );

  const CHUNK = 75;
  for (let i = 0; i < pendingBatch.length; i += CHUNK) {
    const slice = pendingBatch.slice(i, i + CHUNK);
    const res = await fetchScryfall(`${SCRYFALL_BASE}/cards/collection`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifiers: slice.map((s) => s.identifier) }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      slice.forEach(({ idx }) => {
        results[idx] = {
          input: entries[idx],
          error: `Scryfall ${res.status}: ${body.slice(0, 120)}`,
        };
      });
      continue;
    }
    const payload = (await res.json()) as {
      data: ScryfallCard[];
      not_found: Array<Record<string, string>>;
    };

    const found = new Map<string, ScryfallCard>();
    for (const card of payload.data) {
      found.set(card.name.toLowerCase(), card);
      found.set(`${card.set}/${card.collector_number}`.toLowerCase(), card);
    }

    for (const { idx, identifier } of slice) {
      const entry = entries[idx];
      const lookupKey =
        "set" in identifier
          ? `${identifier.set}/${identifier.collector_number}`.toLowerCase()
          : identifier.name.toLowerCase();
      const card = found.get(lookupKey);
      if (card) {
        cache.set(keyFor(entry, mode), card);
        results[idx] = { input: entry, card };
      } else {
        results[idx] = {
          input: entry,
          error: `Not found on Scryfall: ${entry.name}${
            entry.setCode ? ` (${entry.setCode.toUpperCase()})` : ""
          }`,
        };
      }
    }
  }

  for (const { idx } of pendingIndividual) {
    const entry = entries[idx];
    const result = await resolveOne(entry, mode);
    if (result.card) cache.set(keyFor(entry, mode), result.card);
    results[idx] = { input: entry, ...result };
  }

  return results;
}

export function primaryImage(card: ScryfallCard): string | undefined {
  if (card.image_uris?.normal) return card.image_uris.normal;
  return card.card_faces?.[0]?.image_uris?.normal;
}

export function smallImage(card: ScryfallCard): string | undefined {
  if (card.image_uris?.small) return card.image_uris.small;
  return card.card_faces?.[0]?.image_uris?.small;
}
