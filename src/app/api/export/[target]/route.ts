import { NextResponse } from "next/server";
import { generateExport, type ExportTarget } from "@/lib/exporters";
import type { ResolvedEntry } from "@/lib/types";

export const runtime = "nodejs";

const VALID: ExportTarget[] = [
  "moxfield",
  "archidekt",
  "manabox",
  "universal",
  "tappedout",
  "deckbox",
];

export async function POST(
  req: Request,
  { params }: { params: Promise<{ target: string }> }
): Promise<Response> {
  const { target } = await params;
  if (!VALID.includes(target as ExportTarget)) {
    return NextResponse.json({ error: `Unknown target: ${target}` }, { status: 400 });
  }

  let body: { entries?: ResolvedEntry[] };
  try {
    body = (await req.json()) as { entries?: ResolvedEntry[] };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.entries || !Array.isArray(body.entries) || body.entries.length === 0) {
    return NextResponse.json({ error: "No entries provided." }, { status: 400 });
  }

  const bundle = generateExport(target as ExportTarget, body.entries);

  return new NextResponse(bundle.content, {
    headers: {
      "Content-Type": bundle.mimeType,
      "Content-Disposition": `attachment; filename="${bundle.filename}"`,
    },
  });
}
