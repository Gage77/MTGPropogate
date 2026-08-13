import { NextResponse } from "next/server";
import { resolveCards } from "@/lib/scryfall";
import type { ParsedEntry, PrintingMode } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CHUNK = 2000;

function coerceMode(v: unknown): PrintingMode {
  return v === "cheapest" ? "cheapest" : "default";
}

export async function POST(req: Request): Promise<Response> {
  let body: { entries?: ParsedEntry[]; mode?: string };
  try {
    body = (await req.json()) as { entries?: ParsedEntry[]; mode?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const entries = body.entries;
  if (!Array.isArray(entries) || entries.length === 0) {
    return NextResponse.json({ error: "No entries provided." }, { status: 400 });
  }
  if (entries.length > MAX_CHUNK) {
    return NextResponse.json(
      { error: `Chunk too large (${entries.length}). Max ${MAX_CHUNK} per request.` },
      { status: 400 }
    );
  }

  const mode = coerceMode(body.mode);

  try {
    const resolved = await resolveCards(entries, mode);
    return NextResponse.json({ entries: resolved });
  } catch (err) {
    return NextResponse.json(
      { error: `Scryfall lookup failed: ${(err as Error).message}` },
      { status: 502 }
    );
  }
}
