"use client";

import { useCallback, useRef, useState } from "react";
import type { PrintingMode } from "@/lib/types";

type Props = {
  onSubmit: (text: string, sourceLabel: string, mode: PrintingMode) => void;
  busy: boolean;
};

const SAMPLE_COLLECTION = `4 Sol Ring (C21) 263
1 Rhystic Study (JMP) 82
1 Smothering Tithe (RNA) 22
1 Cyclonic Rift (RTR) 61
1 Atraxa, Grand Unifier (ONE) 196
20 Island (SLD) 1670`;

const SAMPLE_DECK = `Commander
1 Atraxa, Grand Unifier (ONE) 196

Deck
1 Sol Ring (C21) 263
1 Rhystic Study
1 Smothering Tithe
1 Cyclonic Rift *F*
1 Swords to Plowshares
1 Path to Exile

Sideboard
1 Force of Will
1 Mana Drain`;

export function UploadZone({ onSubmit, busy }: Props) {
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mode, setMode] = useState<PrintingMode>("default");
  const inputRef = useRef<HTMLInputElement>(null);

  const readFile = useCallback((file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      setText(result);
    };
    reader.readAsText(file);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) readFile(file);
    },
    [readFile]
  );

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`dashed-drop ${dragging ? "dragging" : ""} px-6 py-10 text-center cursor-pointer select-none`}
      >
        <div className="text-lg font-medium">
          {fileName ? `Loaded: ${fileName}` : "Drop your collection or deck file here"}
        </div>
        <div className="text-sm text-[var(--text-dim)] mt-1">
          or click to choose · CSV, TXT, or paste below
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) readFile(f);
          }}
        />
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"Paste a decklist or collection here...\n\n" + SAMPLE_COLLECTION}
        className="w-full min-h-[240px] card-frame p-4 font-mono text-sm resize-y focus:outline-none focus:border-[var(--accent)]"
        spellCheck={false}
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          className="btn btn-primary"
          disabled={busy || !text.trim()}
          onClick={() => onSubmit(text, fileName ?? "pasted collection", mode)}
        >
          {busy ? "Looking up cards…" : "Look up on Scryfall"}
        </button>
        <div className="card-frame flex items-center gap-2 px-2 py-1 text-xs">
          <span className="text-[var(--text-dim)] pl-1">For name-only cards:</span>
          <label className="flex items-center gap-1 px-2 py-1 rounded cursor-pointer">
            <input
              type="radio"
              name="mode"
              checked={mode === "default"}
              onChange={() => setMode("default")}
            />
            latest printing
          </label>
          <label className="flex items-center gap-1 px-2 py-1 rounded cursor-pointer">
            <input
              type="radio"
              name="mode"
              checked={mode === "cheapest"}
              onChange={() => setMode("cheapest")}
            />
            cheapest USD
          </label>
        </div>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setText(SAMPLE_COLLECTION);
            setFileName(null);
          }}
        >
          Sample collection
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setText(SAMPLE_DECK);
            setFileName(null);
          }}
        >
          Sample deck
        </button>
        <button
          className="btn"
          disabled={busy || (!text && !fileName)}
          onClick={() => {
            setText("");
            setFileName(null);
            if (inputRef.current) inputRef.current.value = "";
          }}
        >
          Clear
        </button>
      </div>

      <div className="text-xs text-[var(--text-dim)] flex flex-wrap gap-1">
        <span className="pill">MTGA/MTGO text</span>
        <span className="pill">CSV auto-detect</span>
        <span className="pill">Deck sections</span>
        <span className="pill">Foil markers *F* / *E*</span>
        <span className="pill">up to 5,000 cards</span>
      </div>
    </div>
  );
}
