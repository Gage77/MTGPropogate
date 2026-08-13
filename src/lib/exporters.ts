import type { DeckSection, ResolvedEntry } from "./types";

export type ExportTarget =
  | "moxfield"
  | "archidekt"
  | "manabox"
  | "universal"
  | "tappedout"
  | "deckbox";

export type ExportBundle = {
  filename: string;
  mimeType: string;
  content: string;
  notes?: string;
};

function csvEscape(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function csvRow(cells: Array<string | number | undefined | null>): string {
  return cells.map(csvEscape).join(",");
}

function resolvedName(entry: ResolvedEntry): string {
  return entry.card?.name ?? entry.input.name;
}

function resolvedSet(entry: ResolvedEntry): string | undefined {
  return entry.card?.set ?? entry.input.setCode;
}

function resolvedCollector(entry: ResolvedEntry): string | undefined {
  return entry.card?.collector_number ?? entry.input.collectorNumber;
}

function resolvedFinish(entry: ResolvedEntry): "foil" | "etched" | "nonfoil" {
  return entry.input.finish ?? "nonfoil";
}

function usableEntries(entries: ResolvedEntry[]): ResolvedEntry[] {
  return entries.filter((e) => e.card || e.input.name);
}

const SECTION_LABELS: Record<DeckSection, string> = {
  commander: "Commander",
  companion: "Companion",
  mainboard: "Deck",
  sideboard: "Sideboard",
  maybeboard: "Maybeboard",
};

const SECTION_ORDER: DeckSection[] = [
  "commander",
  "companion",
  "mainboard",
  "sideboard",
  "maybeboard",
];

function groupBySection(
  entries: ResolvedEntry[]
): Array<{ section: DeckSection | undefined; entries: ResolvedEntry[] }> {
  const seen = new Set<DeckSection>();
  const buckets = new Map<DeckSection | "_none", ResolvedEntry[]>();
  for (const entry of entries) {
    const key = entry.input.section ?? "_none";
    if (entry.input.section) seen.add(entry.input.section);
    const arr = buckets.get(key) ?? [];
    arr.push(entry);
    buckets.set(key, arr);
  }
  const groups: Array<{ section: DeckSection | undefined; entries: ResolvedEntry[] }> = [];
  if (buckets.has("_none")) {
    groups.push({ section: undefined, entries: buckets.get("_none")! });
  }
  for (const section of SECTION_ORDER) {
    if (seen.has(section)) {
      groups.push({ section, entries: buckets.get(section)! });
    }
  }
  return groups;
}

function formatTextLine(entry: ResolvedEntry): string {
  const setCode = resolvedSet(entry);
  const collector = resolvedCollector(entry);
  const finish = resolvedFinish(entry);
  const foilMark = finish === "foil" ? " *F*" : finish === "etched" ? " *E*" : "";
  if (setCode && collector) {
    return `${entry.input.quantity} ${resolvedName(entry)} (${setCode.toUpperCase()}) ${collector}${foilMark}`;
  }
  return `${entry.input.quantity} ${resolvedName(entry)}${foilMark}`;
}

export function toUniversalText(entries: ResolvedEntry[]): ExportBundle {
  const usable = usableEntries(entries);
  const groups = groupBySection(usable);
  const lines: string[] = [];
  const multiSection = groups.length > 1;
  for (const group of groups) {
    if (multiSection && group.section) {
      if (lines.length > 0) lines.push("");
      lines.push(SECTION_LABELS[group.section]);
    }
    for (const entry of group.entries) lines.push(formatTextLine(entry));
  }
  return {
    filename: "collection-universal.txt",
    mimeType: "text/plain;charset=utf-8",
    content: lines.join("\n") + "\n",
    notes:
      "MTGA/MTGO-style text with Deck/Sideboard/Commander sections. Pastes into Moxfield, Archidekt, ManaBox, TappedOut, and most other sites.",
  };
}

export function toMoxfieldCsv(entries: ResolvedEntry[]): ExportBundle {
  const header = [
    "Count",
    "Tradelist Count",
    "Name",
    "Edition",
    "Condition",
    "Language",
    "Foil",
    "Tags",
    "Last Modified",
    "Collector Number",
    "Alter",
    "Proxy",
    "Purchase Price",
  ];
  const now = new Date().toISOString();
  const rows: string[] = [csvRow(header)];
  for (const entry of usableEntries(entries)) {
    const finish = resolvedFinish(entry);
    rows.push(
      csvRow([
        entry.input.quantity,
        0,
        resolvedName(entry),
        (resolvedSet(entry) ?? "").toUpperCase(),
        entry.input.condition ?? "NM",
        entry.input.language ?? "en",
        finish === "foil" ? "foil" : finish === "etched" ? "etched" : "",
        entry.input.section ?? "",
        now,
        resolvedCollector(entry) ?? "",
        "FALSE",
        "FALSE",
        "",
      ])
    );
  }
  return {
    filename: "moxfield-collection.csv",
    mimeType: "text/csv;charset=utf-8",
    content: rows.join("\n") + "\n",
    notes: "Import at moxfield.com → Collection → Import.",
  };
}

export function toArchidektCsv(entries: ResolvedEntry[]): ExportBundle {
  const header = [
    "Quantity",
    "Name",
    "Finish",
    "Condition",
    "Language",
    "Set Code",
    "Collector Number",
    "Purchase Price",
    "Tags",
  ];
  const rows: string[] = [csvRow(header)];
  for (const entry of usableEntries(entries)) {
    const finish = resolvedFinish(entry);
    rows.push(
      csvRow([
        entry.input.quantity,
        resolvedName(entry),
        finish === "foil" ? "Foil" : finish === "etched" ? "Etched" : "Normal",
        entry.input.condition ?? "NM",
        entry.input.language ?? "EN",
        (resolvedSet(entry) ?? "").toUpperCase(),
        resolvedCollector(entry) ?? "",
        "",
        entry.input.section ?? "",
      ])
    );
  }
  return {
    filename: "archidekt-collection.csv",
    mimeType: "text/csv;charset=utf-8",
    content: rows.join("\n") + "\n",
    notes: "Archidekt Collection → Import CSV.",
  };
}

export function toManaBoxCsv(entries: ResolvedEntry[]): ExportBundle {
  const header = [
    "Name",
    "Set code",
    "Set name",
    "Collector number",
    "Foil",
    "Rarity",
    "Quantity",
    "ManaBox ID",
    "Scryfall ID",
    "Purchase price",
    "Misprint",
    "Altered",
    "Condition",
    "Language",
    "Purchase price currency",
  ];
  const rows: string[] = [csvRow(header)];
  for (const entry of usableEntries(entries)) {
    const finish = resolvedFinish(entry);
    rows.push(
      csvRow([
        resolvedName(entry),
        (resolvedSet(entry) ?? "").toLowerCase(),
        entry.card?.set_name ?? "",
        resolvedCollector(entry) ?? "",
        finish === "foil" ? "foil" : finish === "etched" ? "etched" : "normal",
        entry.card?.rarity ?? "",
        entry.input.quantity,
        "",
        entry.card?.id ?? "",
        "",
        "false",
        "false",
        entry.input.condition ?? "near_mint",
        (entry.input.language ?? "en").toLowerCase(),
        "USD",
      ])
    );
  }
  return {
    filename: "manabox-collection.csv",
    mimeType: "text/csv;charset=utf-8",
    content: rows.join("\n") + "\n",
    notes: "ManaBox app → Collection → Import CSV. Scryfall ID gives exact printing matches.",
  };
}

export function toTappedOutText(entries: ResolvedEntry[]): ExportBundle {
  const usable = usableEntries(entries);
  const groups = groupBySection(usable);
  const lines: string[] = [];
  const multiSection = groups.length > 1;
  for (const group of groups) {
    if (multiSection && group.section === "sideboard") {
      if (lines.length > 0) lines.push("");
      lines.push("Sideboard:");
    } else if (multiSection && group.section && group.section !== "mainboard") {
      if (lines.length > 0) lines.push("");
      lines.push(`${SECTION_LABELS[group.section]}:`);
    }
    for (const entry of group.entries) {
      const setCode = resolvedSet(entry);
      const finish = resolvedFinish(entry);
      const foilMark = finish === "foil" ? " *F*" : finish === "etched" ? " *E*" : "";
      const setTag = setCode ? ` [${setCode.toUpperCase()}]` : "";
      lines.push(`${entry.input.quantity}x ${resolvedName(entry)}${setTag}${foilMark}`);
    }
  }
  return {
    filename: "tappedout-list.txt",
    mimeType: "text/plain;charset=utf-8",
    content: lines.join("\n") + "\n",
    notes:
      "TappedOut → Inventory or Deck → paste. Uses '1x Name [SET]' with a Sideboard: separator.",
  };
}

export function toDeckboxCsv(entries: ResolvedEntry[]): ExportBundle {
  const header = [
    "Count",
    "Tradelist Count",
    "Name",
    "Edition",
    "Card Number",
    "Condition",
    "Language",
    "Foil",
    "Signed",
    "Artist Proof",
    "Altered Art",
    "Misprint",
    "Promo",
    "Textless",
    "My Price",
  ];
  const rows: string[] = [csvRow(header)];
  for (const entry of usableEntries(entries)) {
    const finish = resolvedFinish(entry);
    rows.push(
      csvRow([
        entry.input.quantity,
        0,
        resolvedName(entry),
        entry.card?.set_name ?? (entry.input.setCode?.toUpperCase() ?? ""),
        resolvedCollector(entry) ?? "",
        entry.input.condition === "NM"
          ? "Near Mint"
          : entry.input.condition === "LP"
            ? "Good (Lightly Played)"
            : entry.input.condition === "MP"
              ? "Played"
              : entry.input.condition === "HP"
                ? "Heavily Played"
                : entry.input.condition === "DMG"
                  ? "Poor"
                  : "Near Mint",
        entry.input.language ?? "English",
        finish === "foil" || finish === "etched" ? "foil" : "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
      ])
    );
  }
  return {
    filename: "deckbox-inventory.csv",
    mimeType: "text/csv;charset=utf-8",
    content: rows.join("\n") + "\n",
    notes:
      "Deckbox → Inventory → Import CSV. Edition uses the full set name (Deckbox's convention).",
  };
}

export function generateExport(
  target: ExportTarget,
  entries: ResolvedEntry[]
): ExportBundle {
  switch (target) {
    case "moxfield":
      return toMoxfieldCsv(entries);
    case "archidekt":
      return toArchidektCsv(entries);
    case "manabox":
      return toManaBoxCsv(entries);
    case "universal":
      return toUniversalText(entries);
    case "tappedout":
      return toTappedOutText(entries);
    case "deckbox":
      return toDeckboxCsv(entries);
  }
}
