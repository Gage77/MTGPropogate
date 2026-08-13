"use client";

import { useState } from "react";
import type { ResolvedEntry } from "@/lib/types";
import type { CommanderLink } from "@/lib/edhrec";

type Props = {
  entries: ResolvedEntry[];
  commanders: CommanderLink[];
};

type Destination = {
  key: "moxfield" | "archidekt" | "manabox" | "universal" | "tappedout" | "deckbox";
  label: string;
  tagline: string;
  href: string;
  hint: string;
  gradient: string;
};

const DESTINATIONS: Destination[] = [
  {
    key: "moxfield",
    label: "Moxfield",
    tagline: "moxfield.com",
    href: "https://www.moxfield.com/account/collection",
    hint: "Collection → Import CSV.",
    gradient: "from-indigo-500/20 to-purple-500/20",
  },
  {
    key: "archidekt",
    label: "Archidekt",
    tagline: "archidekt.com",
    href: "https://archidekt.com/collection/v2",
    hint: "Collection → Import CSV.",
    gradient: "from-emerald-500/20 to-teal-500/20",
  },
  {
    key: "manabox",
    label: "ManaBox",
    tagline: "manabox.app (mobile)",
    href: "https://manabox.app/",
    hint: "Send the CSV to your phone → Collection → Import.",
    gradient: "from-sky-500/20 to-cyan-500/20",
  },
  {
    key: "tappedout",
    label: "TappedOut",
    tagline: "tappedout.net",
    href: "https://tappedout.net/",
    hint: "Inventory or Deck → paste the text.",
    gradient: "from-yellow-500/20 to-lime-500/20",
  },
  {
    key: "deckbox",
    label: "Deckbox",
    tagline: "deckbox.org",
    href: "https://deckbox.org/",
    hint: "Inventory → Import CSV (uses full set names).",
    gradient: "from-fuchsia-500/20 to-rose-500/20",
  },
  {
    key: "universal",
    label: "Universal Text",
    tagline: "MTGA / MTGO format",
    href: "#",
    hint: "Paste into most sites: '1 Name (SET) NUM' with section headers.",
    gradient: "from-amber-500/20 to-orange-500/20",
  },
];

export function ExportPanel({ entries, commanders }: Props) {
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (target: Destination["key"]) => {
    setDownloading(target);
    try {
      const res = await fetch(`/api/export/${target}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const filename =
        res.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? `${target}-export`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {DESTINATIONS.map((d) => (
          <div
            key={d.key}
            className={`card-frame p-4 flex flex-col gap-3 bg-gradient-to-br ${d.gradient}`}
          >
            <div>
              <div className="text-lg font-semibold">{d.label}</div>
              <div className="text-xs text-[var(--text-dim)] font-mono">{d.tagline}</div>
            </div>
            <div className="text-xs text-[var(--text-dim)] flex-1">{d.hint}</div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => download(d.key)}
                disabled={downloading !== null}
                className="btn btn-primary"
              >
                {downloading === d.key ? "…" : "Download"}
              </button>
              {d.href !== "#" && (
                <a href={d.href} target="_blank" rel="noopener noreferrer" className="btn">
                  Open site ↗
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="card-frame p-4 bg-gradient-to-br from-rose-500/10 to-pink-500/10">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <div className="text-lg font-semibold">EDHREC</div>
            <div className="text-xs text-[var(--text-dim)] font-mono">edhrec.com</div>
            <div className="text-sm text-[var(--text-dim)] mt-2">
              EDHREC aggregates data from other deckbuilders and doesn&apos;t accept
              collection uploads. Once you&apos;ve imported into Moxfield or Archidekt,
              your decks will be reflected there. In the meantime, here are direct links
              to the recommendation pages for legendary creatures in your list:
            </div>
          </div>
        </div>
        {commanders.length === 0 ? (
          <div className="mt-3 text-sm text-[var(--text-dim)]">
            No legendary creatures found in this list.
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {commanders.map((c) => (
              <a
                key={c.url}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
              >
                {c.name} ↗
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
