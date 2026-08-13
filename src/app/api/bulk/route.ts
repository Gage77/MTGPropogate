import { NextResponse } from "next/server";
import { bulkStatus, warmup } from "@/lib/scryfallBulk";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(): Promise<Response> {
  return NextResponse.json(bulkStatus());
}

export async function POST(): Promise<Response> {
  try {
    const result = await warmup();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 502 }
    );
  }
}
