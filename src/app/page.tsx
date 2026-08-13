"use client";

import { useEffect, useRef, useState } from "react";
import { UploadZone } from "@/components/UploadZone";
import { CollectionPreview } from "@/components/CollectionPreview";
import { ExportPanel } from "@/components/ExportPanel";
import { ResolveProgressPanel } from "@/components/ResolveProgressPanel";
import { parseCollection } from "@/lib/parsers";
import { detectCommanders, type CommanderLink } from "@/lib/edhrec";
import {
  ResolveError,
  resolveInChunks,
  type ResolveProgress,
} from "@/lib/resolveClient";
import type { DeckSection, PrintingMode, ResolvedEntry } from "@/lib/types";

const MAX_PARSE_ENTRIES = 100_000;

type BulkStatus =
  | { kind: "unloaded" }
  | { kind: "loading" }
  | { kind: "ready"; cards: number; loadedAt: string };

type LoadedMeta = {
  sourceLabel: string;
  mode: PrintingMode;
  format: "csv" | "text";
  skipped: number;
  sections: DeckSection[];
};

type AppState =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | {
      kind: "resolving";
      meta: LoadedMeta;
      progress: ResolveProgress;
      resolved: ResolvedEntry[];
      startedAt: number;
    }
  | {
      kind: "loaded";
      meta: LoadedMeta;
      resolved: ResolvedEntry[];
      commanders: CommanderLink[];
      partial: boolean;
    };

export default function Home() {
  const [state, setState] = useState<AppState>({ kind: "idle" });
  const [bulk, setBulk] = useState<BulkStatus>({ kind: "unloaded" });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/bulk")
      .then((r) => r.json())
      .then((d) => setBulk(d))
      .catch(() => {});
  }, []);

  const warmupBulk = async () => {
    setBulk({ kind: "loading" });
    try {
      const res = await fetch("/api/bulk", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        setBulk({ kind: "ready", cards: data.cards, loadedAt: data.loadedAt });
      } else {
        setBulk({ kind: "unloaded" });
        alert(data.error);
      }
    } catch (err) {
      setBulk({ kind: "unloaded" });
      alert((err as Error).message);
    }
  };

  const submit = async (text: string, sourceLabel: string, mode: PrintingMode) => {
    const parsed = parseCollection(text);
    if (parsed.entries.length === 0) {
      setState({
        kind: "error",
        message:
          "Could not find any card entries. Supported formats: '1 Lightning Bolt', '4x Sol Ring (C21) 263', or CSV with Name/Quantity columns.",
      });
      return;
    }
    if (parsed.entries.length > MAX_PARSE_ENTRIES) {
      setState({
        kind: "error",
        message: `Too many entries (${parsed.entries.length.toLocaleString()}). Max is ${MAX_PARSE_ENTRIES.toLocaleString()}.`,
      });
      return;
    }

    const meta: LoadedMeta = {
      sourceLabel,
      mode,
      format: parsed.format,
      skipped: parsed.skipped,
      sections: parsed.sections,
    };
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();
    const initialProgress: ResolveProgress = {
      totalEntries: parsed.entries.length,
      resolvedEntries: 0,
      totalChunks: Math.ceil(parsed.entries.length / 500),
      completedChunks: 0,
      currentChunkSize: 0,
    };
    setState({
      kind: "resolving",
      meta,
      progress: initialProgress,
      resolved: [],
      startedAt,
    });

    const acc: ResolvedEntry[] = [];
    try {
      await resolveInChunks(parsed.entries, {
        mode,
        chunkSize: 500,
        signal: controller.signal,
        onChunk: (chunk, progress) => {
          acc.push(...chunk);
          setState((prev) =>
            prev.kind === "resolving"
              ? { ...prev, progress: { ...progress }, resolved: [...acc] }
              : prev
          );
        },
      });
      setState({
        kind: "loaded",
        meta,
        resolved: acc,
        commanders: detectCommanders(acc),
        partial: false,
      });
    } catch (err) {
      if (err instanceof ResolveError) {
        if (acc.length > 0) {
          setState({
            kind: "loaded",
            meta,
            resolved: acc,
            commanders: detectCommanders(acc),
            partial: true,
          });
          return;
        }
        setState({ kind: "error", message: err.message });
        return;
      }
      setState({ kind: "error", message: (err as Error).message });
    } finally {
      abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
  };

  const reset = () => setState({ kind: "idle" });

  return (
    <main className="min-h-screen">
      <header className="max-w-6xl mx-auto px-6 pt-10 pb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 grid place-items-center text-black font-black text-lg">
            ♦
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">MTG Propagate</h1>
            <div className="text-sm text-[var(--text-dim)]">
              One collection in. Import files for Moxfield, Archidekt, ManaBox, TappedOut & Deckbox out.
            </div>
          </div>
          <BulkPill status={bulk} onWarmup={warmupBulk} />
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-6 pb-6 flex flex-col gap-6">
        {state.kind === "idle" && (
          <div className="card-frame p-6">
            <UploadZone onSubmit={submit} busy={false} />
          </div>
        )}

        {state.kind === "error" && (
          <div className="card-frame p-6">
            <UploadZone onSubmit={submit} busy={false} />
            <div className="mt-4 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
              {state.message}
            </div>
          </div>
        )}

        {state.kind === "resolving" && (
          <>
            <ResolveProgressPanel
              progress={state.progress}
              onCancel={cancel}
              startedAt={state.startedAt}
            />
            {state.resolved.length > 0 && (
              <div className="opacity-80">
                <CollectionPreview
                  entries={state.resolved}
                  sections={state.meta.sections}
                />
              </div>
            )}
          </>
        )}

        {state.kind === "loaded" && (
          <>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="text-sm text-[var(--text-dim)] flex flex-wrap gap-2 items-center">
                <span>
                  Loaded <span className="font-mono">{state.meta.sourceLabel}</span>
                </span>
                {state.meta.skipped > 0 && (
                  <span className="pill">
                    skipped {state.meta.skipped} unparseable line(s)
                  </span>
                )}
                <span className="pill">
                  mode: {state.meta.mode === "cheapest" ? "cheapest USD" : "latest printing"}
                </span>
                {state.partial && (
                  <span className="pill" style={{ color: "#fca5a5", borderColor: "#7f1d1d" }}>
                    partial · cancelled or failed midway
                  </span>
                )}
              </div>
              <button className="btn" onClick={reset}>
                Upload another
              </button>
            </div>

            <CollectionPreview entries={state.resolved} sections={state.meta.sections} />
            <ExportPanel entries={state.resolved} commanders={state.commanders} />
          </>
        )}
      </section>

      <footer className="max-w-6xl mx-auto px-6 py-10 text-xs text-[var(--text-dim)] flex flex-wrap gap-4 justify-between">
        <div>
          Card data by{" "}
          <a
            href="https://scryfall.com"
            className="underline hover:text-[var(--accent)]"
            target="_blank"
            rel="noopener noreferrer"
          >
            Scryfall
          </a>
          . Not affiliated with Wizards of the Coast.
        </div>
        <div className="font-mono">MTG Propagate</div>
      </footer>
    </main>
  );
}

function BulkPill({
  status,
  onWarmup,
}: {
  status: BulkStatus;
  onWarmup: () => void;
}) {
  if (status.kind === "ready") {
    return (
      <span className="pill" title={`Loaded ${status.loadedAt}`}>
        <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
        Bulk cache: {status.cards.toLocaleString()} cards
      </span>
    );
  }
  if (status.kind === "loading") {
    return (
      <span className="pill">
        <span className="w-2 h-2 rounded-full bg-amber-400 inline-block animate-pulse" />
        Downloading bulk data…
      </span>
    );
  }
  return (
    <button className="btn" onClick={onWarmup}>
      Warm up Scryfall bulk cache
    </button>
  );
}
