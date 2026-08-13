"use client";

import type { ResolveProgress } from "@/lib/resolveClient";

type Props = {
  progress: ResolveProgress;
  onCancel: () => void;
  startedAt: number;
};

function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

export function ResolveProgressPanel({ progress, onCancel, startedAt }: Props) {
  const percent =
    progress.totalEntries === 0
      ? 0
      : Math.min(100, Math.round((progress.resolvedEntries / progress.totalEntries) * 100));

  const elapsed = Date.now() - startedAt;
  const rate = elapsed > 0 && progress.resolvedEntries > 0
    ? (progress.resolvedEntries / (elapsed / 1000))
    : 0;
  const remaining = progress.totalEntries - progress.resolvedEntries;
  const etaSec = rate > 0 ? Math.ceil(remaining / rate) : null;

  return (
    <div className="card-frame p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="text-lg font-semibold">Resolving on Scryfall…</div>
          <div className="text-sm text-[var(--text-dim)]">
            {progress.resolvedEntries.toLocaleString()} of{" "}
            {progress.totalEntries.toLocaleString()} cards ·{" "}
            chunk {progress.completedChunks}/{progress.totalChunks}
          </div>
        </div>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>

      <div className="relative h-3 rounded-full bg-[var(--surface-2)] overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-400 to-amber-600 transition-[width] duration-200"
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-xs text-[var(--text-dim)] font-mono">
        <span>{percent}%</span>
        <span>
          {rate > 0 && (
            <>
              {Math.round(rate).toLocaleString()} cards/s
              {etaSec !== null && ` · ~${formatDuration(etaSec * 1000)} left`}
            </>
          )}
        </span>
        <span>{formatDuration(elapsed)} elapsed</span>
      </div>
    </div>
  );
}
