"use client";

import { Fragment, useMemo, useState } from "react";
import type { DeckSection, ResolvedEntry } from "@/lib/types";

type Props = {
  entries: ResolvedEntry[];
  sections: DeckSection[];
};

const SECTION_LABEL: Record<DeckSection, string> = {
  commander: "Commander",
  companion: "Companion",
  mainboard: "Mainboard",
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

function colorIdentitySymbols(identity?: string[]): string {
  if (!identity || identity.length === 0) return "C";
  return identity.join("");
}

function formatPrice(entry: ResolvedEntry): string {
  const p = entry.card?.prices;
  if (!p) return "—";
  const price =
    entry.input.finish === "foil"
      ? p.usd_foil
      : entry.input.finish === "etched"
        ? p.usd_etched
        : p.usd;
  if (!price) return "—";
  return `$${Number(price).toFixed(2)}`;
}

function priceNum(entry: ResolvedEntry): number {
  const p = entry.card?.prices;
  const raw =
    entry.input.finish === "foil"
      ? p?.usd_foil
      : entry.input.finish === "etched"
        ? p?.usd_etched
        : p?.usd;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function imageFor(entry: ResolvedEntry): string | undefined {
  const c = entry.card;
  if (!c) return undefined;
  return c.image_uris?.small ?? c.card_faces?.[0]?.image_uris?.small;
}

function largeImageFor(entry: ResolvedEntry): string | undefined {
  const c = entry.card;
  if (!c) return undefined;
  return c.image_uris?.normal ?? c.card_faces?.[0]?.image_uris?.normal;
}

export function CollectionPreview({ entries, sections }: Props) {
  const [filter, setFilter] = useState("");
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);
  const [hovered, setHovered] = useState<{ x: number; y: number; url: string } | null>(null);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return entries.filter((e) => {
      if (showErrorsOnly && !e.error) return false;
      if (!q) return true;
      const name = (e.card?.name ?? e.input.name).toLowerCase();
      return name.includes(q);
    });
  }, [entries, filter, showErrorsOnly]);

  const grouped = useMemo(() => {
    if (sections.length === 0) {
      return [{ section: undefined as DeckSection | undefined, entries: filtered }];
    }
    const buckets = new Map<DeckSection | "_none", ResolvedEntry[]>();
    for (const entry of filtered) {
      const key = entry.input.section ?? "_none";
      const arr = buckets.get(key) ?? [];
      arr.push(entry);
      buckets.set(key, arr);
    }
    const groups: Array<{ section: DeckSection | undefined; entries: ResolvedEntry[] }> = [];
    for (const section of SECTION_ORDER) {
      if (buckets.has(section)) groups.push({ section, entries: buckets.get(section)! });
    }
    if (buckets.has("_none")) groups.push({ section: undefined, entries: buckets.get("_none")! });
    return groups;
  }, [filtered, sections]);

  const stats = useMemo(() => {
    let cards = 0;
    let unique = 0;
    let value = 0;
    let unresolved = 0;
    for (const e of entries) {
      cards += e.input.quantity;
      unique += 1;
      if (e.error) unresolved++;
      value += priceNum(e) * e.input.quantity;
    }
    return { cards, unique, value, unresolved };
  }, [entries]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-col">
          <div className="text-xs text-[var(--text-dim)] uppercase tracking-wider">Cards</div>
          <div className="text-2xl font-semibold">{stats.cards.toLocaleString()}</div>
        </div>
        <div className="flex flex-col">
          <div className="text-xs text-[var(--text-dim)] uppercase tracking-wider">Unique</div>
          <div className="text-2xl font-semibold">{stats.unique.toLocaleString()}</div>
        </div>
        <div className="flex flex-col">
          <div className="text-xs text-[var(--text-dim)] uppercase tracking-wider">Value (USD)</div>
          <div className="text-2xl font-semibold">${stats.value.toFixed(2)}</div>
        </div>
        {stats.unresolved > 0 && (
          <div className="flex flex-col">
            <div className="text-xs text-red-400 uppercase tracking-wider">Unresolved</div>
            <div className="text-2xl font-semibold text-red-400">{stats.unresolved}</div>
          </div>
        )}
        {sections.length > 0 && (
          <div className="flex flex-col">
            <div className="text-xs text-[var(--text-dim)] uppercase tracking-wider">Sections</div>
            <div className="flex flex-wrap gap-1 mt-1">
              {sections.map((s) => (
                <span key={s} className="pill">
                  {SECTION_LABEL[s]}
                </span>
              ))}
            </div>
          </div>
        )}
        <div className="flex-1" />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter cards…"
          className="card-frame px-3 py-1.5 text-sm w-56 focus:outline-none focus:border-[var(--accent)]"
        />
        {stats.unresolved > 0 && (
          <label className="text-sm flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showErrorsOnly}
              onChange={(e) => setShowErrorsOnly(e.target.checked)}
            />
            Errors only
          </label>
        )}
      </div>

      <div className="card-frame overflow-hidden">
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--surface-2)] text-[var(--text-dim)] uppercase text-xs tracking-wider z-10">
              <tr>
                <th className="text-left px-3 py-2 w-16">Qty</th>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2 w-24">Set</th>
                <th className="text-left px-3 py-2 w-20">Colors</th>
                <th className="text-left px-3 py-2 w-20">Finish</th>
                <th className="text-right px-3 py-2 w-24">Price</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((group, gi) => (
                <Fragment key={`g-${gi}`}>
                  {group.section && (
                    <tr className="bg-[var(--surface-2)]">
                      <td
                        colSpan={6}
                        className="px-3 py-2 text-xs uppercase tracking-widest text-[var(--accent)] font-semibold border-t border-[var(--border)]"
                      >
                        {SECTION_LABEL[group.section]} ·{" "}
                        <span className="text-[var(--text-dim)] font-normal">
                          {group.entries.reduce((s, e) => s + e.input.quantity, 0)} cards
                        </span>
                      </td>
                    </tr>
                  )}
                  {group.entries.map((entry, idx) => {
                    const img = imageFor(entry);
                    const large = largeImageFor(entry);
                    return (
                      <tr
                        key={`row-${gi}-${idx}`}
                        className={`border-t border-[var(--border)] ${
                          entry.error ? "bg-red-500/5" : ""
                        }`}
                        onMouseEnter={(e) => {
                          if (large) setHovered({ x: e.clientX, y: e.clientY, url: large });
                        }}
                        onMouseMove={(e) => {
                          if (large) setHovered({ x: e.clientX, y: e.clientY, url: large });
                        }}
                        onMouseLeave={() => setHovered(null)}
                      >
                        <td className="px-3 py-2 font-mono">{entry.input.quantity}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            {img ? (
                              <div className="w-8 h-11 rounded-sm overflow-hidden bg-[var(--surface-2)] shrink-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                />
                              </div>
                            ) : (
                              <div className="w-8 h-11 rounded-sm bg-[var(--surface-2)] shrink-0" />
                            )}
                            <div className="flex flex-col">
                              <span className="font-medium">
                                {entry.card?.name ?? entry.input.name}
                              </span>
                              {entry.error && (
                                <span className="text-xs text-red-400">{entry.error}</span>
                              )}
                              {entry.card?.type_line && (
                                <span className="text-xs text-[var(--text-dim)]">
                                  {entry.card.type_line}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono text-xs uppercase">
                          {(entry.card?.set ?? entry.input.setCode ?? "").toUpperCase()}
                          {entry.card?.collector_number ? (
                            <span className="text-[var(--text-dim)]">
                              {" "}
                              #{entry.card.collector_number}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {colorIdentitySymbols(entry.card?.color_identity)}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {entry.input.finish ?? "nonfoil"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{formatPrice(entry)}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-[var(--text-dim)]">
                    No matches.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {hovered && (
        <div
          className="fixed pointer-events-none z-50"
          style={{
            left: Math.min(hovered.x + 20, window.innerWidth - 260),
            top: Math.min(hovered.y + 20, window.innerHeight - 360),
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={hovered.url}
            alt=""
            className="w-60 rounded-lg shadow-2xl border border-[var(--border)]"
          />
        </div>
      )}
    </div>
  );
}
