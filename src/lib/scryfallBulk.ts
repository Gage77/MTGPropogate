import { promises as fs } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { promisify } from "node:util";
import type { ScryfallCard } from "./types";

const gunzip = promisify(zlib.gunzip);

const CACHE_DIR = path.join(process.cwd(), ".cache", "scryfall");
const DATA_FILE = path.join(CACHE_DIR, "oracle-cards.json");
const META_FILE = path.join(CACHE_DIR, "oracle-cards.meta.json");

const BULK_MANIFEST = "https://api.scryfall.com/bulk-data/oracle-cards";
const USER_AGENT = "MTGPropagate/0.1";

type BulkManifest = {
  updated_at: string;
  download_uri?: string;
  jsonl_download_uri?: string;
  size?: number;
  compressed_size?: number;
};

type CacheMeta = {
  updated_at: string;
  downloaded_at: string;
  card_count: number;
};

type BulkIndex = {
  byName: Map<string, ScryfallCard>;
  byFaceOnly: Map<string, ScryfallCard>;
};

type BulkState =
  | { kind: "unloaded" }
  | { kind: "loading"; promise: Promise<BulkIndex> }
  | { kind: "ready"; index: BulkIndex; loadedAt: string };

let state: BulkState = { kind: "unloaded" };

const ESSENTIAL_FIELDS = new Set([
  "id",
  "oracle_id",
  "name",
  "set",
  "set_name",
  "collector_number",
  "rarity",
  "mana_cost",
  "cmc",
  "type_line",
  "colors",
  "color_identity",
  "image_uris",
  "card_faces",
  "prices",
  "scryfall_uri",
  "legalities",
]);

function slim(card: Record<string, unknown>): ScryfallCard {
  const out: Record<string, unknown> = {};
  for (const key of ESSENTIAL_FIELDS) {
    if (card[key] !== undefined) out[key] = card[key];
  }
  if (Array.isArray(card.card_faces)) {
    out.card_faces = (card.card_faces as Array<Record<string, unknown>>).map((f) => ({
      name: f.name,
      image_uris: f.image_uris,
      mana_cost: f.mana_cost,
      type_line: f.type_line,
    }));
  }
  return out as unknown as ScryfallCard;
}

async function readMeta(): Promise<CacheMeta | null> {
  try {
    const raw = await fs.readFile(META_FILE, "utf8");
    return JSON.parse(raw) as CacheMeta;
  } catch {
    return null;
  }
}

async function fetchManifest(): Promise<BulkManifest> {
  const res = await fetch(BULK_MANIFEST, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Bulk manifest ${res.status}`);
  return (await res.json()) as BulkManifest;
}

async function downloadFresh(manifest: BulkManifest): Promise<void> {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const url = manifest.jsonl_download_uri ?? manifest.download_uri;
  if (!url) throw new Error("Bulk manifest missing download URL");
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Bulk download ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const isGzip = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
  const decompressed = isGzip ? await gunzip(buf) : buf;
  const text = decompressed.toString("utf8");

  const slimmed: ScryfallCard[] = [];
  if (url.includes(".jsonl") || manifest.jsonl_download_uri) {
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        slimmed.push(slim(JSON.parse(trimmed) as Record<string, unknown>));
      } catch {
        // skip malformed lines
      }
    }
  } else {
    const raw = JSON.parse(text) as Array<Record<string, unknown>>;
    for (const card of raw) slimmed.push(slim(card));
  }

  await fs.writeFile(DATA_FILE, JSON.stringify(slimmed));
  const meta: CacheMeta = {
    updated_at: manifest.updated_at,
    downloaded_at: new Date().toISOString(),
    card_count: slimmed.length,
  };
  await fs.writeFile(META_FILE, JSON.stringify(meta, null, 2));
}

async function loadFromDisk(): Promise<BulkIndex> {
  const raw = await fs.readFile(DATA_FILE, "utf8");
  const cards = JSON.parse(raw) as ScryfallCard[];
  const byName = new Map<string, ScryfallCard>();
  const byFaceOnly = new Map<string, ScryfallCard>();
  for (const card of cards) {
    byName.set(card.name.toLowerCase(), card);
  }
  for (const card of cards) {
    if (!card.card_faces) continue;
    for (const face of card.card_faces) {
      if (!face.name) continue;
      const key = face.name.toLowerCase();
      if (byName.has(key)) continue;
      if (!byFaceOnly.has(key)) byFaceOnly.set(key, card);
    }
  }
  return { byName, byFaceOnly };
}

async function ensureLoaded(): Promise<BulkIndex> {
  if (state.kind === "ready") return state.index;
  if (state.kind === "loading") return state.promise;

  const promise = (async () => {
    const meta = await readMeta();
    let manifest: BulkManifest | null = null;
    try {
      manifest = await fetchManifest();
    } catch {
      // ignore — if we have a local copy, use it
    }
    const needsDownload =
      !meta || (manifest && manifest.updated_at !== meta.updated_at);
    if (needsDownload && manifest) {
      await downloadFresh(manifest);
    }
    const index = await loadFromDisk();
    state = {
      kind: "ready",
      index,
      loadedAt: new Date().toISOString(),
    };
    return index;
  })();

  state = { kind: "loading", promise };
  try {
    return await promise;
  } catch (err) {
    state = { kind: "unloaded" };
    throw err;
  }
}

export async function lookupByName(
  name: string
): Promise<ScryfallCard | undefined> {
  try {
    const { byName, byFaceOnly } = await ensureLoaded();
    const key = name.toLowerCase();
    return byName.get(key) ?? byFaceOnly.get(key);
  } catch {
    return undefined;
  }
}

export async function warmup(): Promise<{ cards: number; loadedAt: string }> {
  const { byName } = await ensureLoaded();
  const loadedAt = state.kind === "ready" ? state.loadedAt : new Date().toISOString();
  return { cards: byName.size, loadedAt };
}

export function bulkStatus(): {
  kind: BulkState["kind"];
  cards?: number;
  loadedAt?: string;
} {
  if (state.kind === "ready") {
    return {
      kind: state.kind,
      cards: state.index.byName.size,
      loadedAt: state.loadedAt,
    };
  }
  return { kind: state.kind };
}
