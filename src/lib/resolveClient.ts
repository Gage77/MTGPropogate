import type { ParsedEntry, PrintingMode, ResolvedEntry } from "./types";

export type ResolveProgress = {
  totalEntries: number;
  resolvedEntries: number;
  totalChunks: number;
  completedChunks: number;
  currentChunkSize: number;
};

export type ResolveOptions = {
  mode: PrintingMode;
  chunkSize?: number;
  signal?: AbortSignal;
  onChunk?: (chunk: ResolvedEntry[], progress: ResolveProgress) => void;
  onProgress?: (progress: ResolveProgress) => void;
};

export class ResolveError extends Error {
  constructor(
    message: string,
    public readonly resolvedSoFar: ResolvedEntry[],
    public readonly cause?: unknown
  ) {
    super(message);
  }
}

function chunkEntries<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export async function resolveInChunks(
  entries: ParsedEntry[],
  options: ResolveOptions
): Promise<ResolvedEntry[]> {
  const chunkSize = options.chunkSize ?? 500;
  const chunks = chunkEntries(entries, chunkSize);
  const all: ResolvedEntry[] = [];

  const progress: ResolveProgress = {
    totalEntries: entries.length,
    resolvedEntries: 0,
    totalChunks: chunks.length,
    completedChunks: 0,
    currentChunkSize: 0,
  };

  options.onProgress?.(progress);

  for (let i = 0; i < chunks.length; i++) {
    if (options.signal?.aborted) {
      throw new ResolveError("Resolve cancelled by user.", all);
    }
    const chunk = chunks[i];
    progress.currentChunkSize = chunk.length;
    options.onProgress?.(progress);

    let res: Response;
    try {
      res = await fetch("/api/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: chunk, mode: options.mode }),
        signal: options.signal,
      });
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        throw new ResolveError("Resolve cancelled by user.", all, err);
      }
      throw new ResolveError(
        `Network error on chunk ${i + 1}/${chunks.length}: ${(err as Error).message}`,
        all,
        err
      );
    }

    if (!res.ok) {
      let body: { error?: string } = {};
      try {
        body = (await res.json()) as { error?: string };
      } catch {}
      throw new ResolveError(
        `Resolve failed on chunk ${i + 1}/${chunks.length}: ${body.error ?? res.statusText}`,
        all
      );
    }

    const payload = (await res.json()) as { entries: ResolvedEntry[] };
    all.push(...payload.entries);
    progress.completedChunks = i + 1;
    progress.resolvedEntries = all.length;
    options.onChunk?.(payload.entries, progress);
    options.onProgress?.(progress);
  }

  return all;
}
