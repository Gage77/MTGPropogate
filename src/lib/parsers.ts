import type { Condition, DeckSection, Finish, ParsedEntry } from "./types";

const CONDITION_MAP: Record<string, Condition> = {
  nm: "NM",
  "near mint": "NM",
  m: "NM",
  mint: "NM",
  lp: "LP",
  "lightly played": "LP",
  "light played": "LP",
  mp: "MP",
  "moderately played": "MP",
  played: "MP",
  hp: "HP",
  "heavily played": "HP",
  dmg: "DMG",
  damaged: "DMG",
  poor: "DMG",
};

function normalizeCondition(v: string | undefined): Condition | undefined {
  if (!v) return undefined;
  const key = v.trim().toLowerCase();
  return CONDITION_MAP[key];
}

function normalizeFinish(v: string | undefined): Finish | undefined {
  if (!v) return undefined;
  const s = v.trim().toLowerCase();
  if (["foil", "true", "yes", "1", "y"].includes(s)) return "foil";
  if (["etched", "foil etched", "foil-etched"].includes(s)) return "etched";
  if (["nonfoil", "normal", "false", "no", "0", "n", ""].includes(s))
    return "nonfoil";
  return undefined;
}

const TEXT_LINE = /^\s*(\d+)\s*[xX]?\s+(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9\-]+))?)?\s*(\*F\*|\*E\*)?\s*$/;

const SECTION_HEADERS: Record<string, DeckSection> = {
  deck: "mainboard",
  mainboard: "mainboard",
  main: "mainboard",
  sideboard: "sideboard",
  side: "sideboard",
  sb: "sideboard",
  commander: "commander",
  commanders: "commander",
  companion: "companion",
  maybeboard: "maybeboard",
  maybe: "maybeboard",
};

function detectSectionHeader(line: string): DeckSection | undefined {
  const cleaned = line
    .trim()
    .replace(/^\/\/\s*/, "")
    .replace(/[:\-—]+$/, "")
    .trim()
    .toLowerCase();
  return SECTION_HEADERS[cleaned];
}

function stripSectionPrefix(line: string): {
  section?: DeckSection;
  rest: string;
} {
  const prefix = line.match(/^(SB|CMDR|COMMANDER):\s*(.+)$/i);
  if (prefix) {
    const tag = prefix[1].toLowerCase();
    const section: DeckSection =
      tag === "sb" ? "sideboard" : "commander";
    return { section, rest: prefix[2] };
  }
  return { rest: line };
}

function parseTextLine(
  line: string,
  currentSection: DeckSection | undefined
): ParsedEntry | undefined {
  const stripped = line.replace(/\s+#.*$/, "").trim();
  if (!stripped) return undefined;
  const { section: lineSection, rest } = stripSectionPrefix(stripped);
  const m = rest.match(TEXT_LINE);
  if (!m) return undefined;
  const [, qtyStr, name, setCode, collectorNumber, foilMarker] = m;
  const qty = parseInt(qtyStr, 10);
  if (!Number.isFinite(qty) || qty < 1) return undefined;
  return {
    quantity: qty,
    name: name.trim(),
    setCode: setCode?.toLowerCase(),
    collectorNumber,
    finish: foilMarker === "*F*" ? "foil" : foilMarker === "*E*" ? "etched" : undefined,
    section: lineSection ?? currentSection,
  };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[\s_\-]+/g, "");
}

const HEADER_ALIASES: Record<string, string[]> = {
  quantity: ["quantity", "count", "qty", "amount", "have"],
  name: ["name", "cardname", "card"],
  setcode: ["set", "setcode", "edition", "editioncode", "expansion"],
  collectornumber: ["collectornumber", "cardnumber", "number", "collector", "collectorno"],
  finish: ["finish", "foil", "printing", "isfoil"],
  condition: ["condition", "cond"],
  language: ["language", "lang"],
  section: ["section", "board"],
};

function buildHeaderIndex(headers: string[]): Record<string, number> {
  const normalized = headers.map(normalizeHeader);
  const idx: Record<string, number> = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      const found = normalized.indexOf(alias);
      if (found !== -1) {
        idx[key] = found;
        break;
      }
    }
  }
  return idx;
}

function normalizeSection(v: string | undefined): DeckSection | undefined {
  if (!v) return undefined;
  return SECTION_HEADERS[v.trim().toLowerCase()];
}

function parseCsv(text: string): ParsedEntry[] {
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return [];
  const headers = splitCsvLine(lines[0]);
  const looksLikeHeader = headers.some((h) => /[a-z]/i.test(h)) && !/^\d+$/.test(headers[0]);
  if (!looksLikeHeader) return [];
  const idx = buildHeaderIndex(headers);
  if (idx.name === undefined) return [];
  const entries: ParsedEntry[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = cols[idx.name]?.replace(/^"|"$/g, "").trim();
    if (!name) continue;
    const qtyRaw = idx.quantity !== undefined ? cols[idx.quantity] : "1";
    const quantity = parseInt(qtyRaw || "1", 10) || 1;
    entries.push({
      quantity,
      name,
      setCode: idx.setcode !== undefined ? cols[idx.setcode]?.toLowerCase() || undefined : undefined,
      collectorNumber:
        idx.collectornumber !== undefined ? cols[idx.collectornumber] || undefined : undefined,
      finish: normalizeFinish(idx.finish !== undefined ? cols[idx.finish] : undefined),
      condition: normalizeCondition(idx.condition !== undefined ? cols[idx.condition] : undefined),
      language: idx.language !== undefined ? cols[idx.language] || undefined : undefined,
      section: normalizeSection(idx.section !== undefined ? cols[idx.section] : undefined),
    });
  }
  return entries;
}

export type ParseResult = {
  entries: ParsedEntry[];
  format: "csv" | "text";
  skipped: number;
  sections: DeckSection[];
};

function collectSections(entries: ParsedEntry[]): DeckSection[] {
  const seen = new Set<DeckSection>();
  for (const e of entries) if (e.section) seen.add(e.section);
  const order: DeckSection[] = [
    "commander",
    "companion",
    "mainboard",
    "sideboard",
    "maybeboard",
  ];
  return order.filter((s) => seen.has(s));
}

export function parseCollection(text: string): ParseResult {
  const trimmed = text.trim();
  if (!trimmed)
    return { entries: [], format: "text", skipped: 0, sections: [] };

  const firstLine = trimmed.split(/\r?\n/, 1)[0];
  const looksCsv =
    firstLine.includes(",") &&
    /name|card/i.test(firstLine) &&
    !/^\d+\s+\S/.test(firstLine);

  if (looksCsv) {
    const entries = parseCsv(trimmed);
    if (entries.length > 0) {
      const totalLines = trimmed.split(/\r?\n/).filter(Boolean).length - 1;
      return {
        entries,
        format: "csv",
        skipped: Math.max(0, totalLines - entries.length),
        sections: collectSections(entries),
      };
    }
  }

  const lines = trimmed.split(/\r?\n/);
  const entries: ParsedEntry[] = [];
  let skipped = 0;
  let currentSection: DeckSection | undefined;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const header = detectSectionHeader(line);
    if (header) {
      currentSection = header;
      continue;
    }
    const parsed = parseTextLine(line, currentSection);
    if (parsed) entries.push(parsed);
    else skipped++;
  }

  const merged = mergeDuplicates(entries);
  return {
    entries: merged,
    format: "text",
    skipped,
    sections: collectSections(merged),
  };
}

function mergeDuplicates(entries: ParsedEntry[]): ParsedEntry[] {
  const map = new Map<string, ParsedEntry>();
  for (const e of entries) {
    const key = [
      e.name.toLowerCase(),
      e.setCode ?? "",
      e.collectorNumber ?? "",
      e.finish ?? "nonfoil",
      e.condition ?? "",
      e.language ?? "",
      e.section ?? "",
    ].join("|");
    const existing = map.get(key);
    if (existing) {
      existing.quantity += e.quantity;
    } else {
      map.set(key, { ...e });
    }
  }
  return Array.from(map.values());
}
