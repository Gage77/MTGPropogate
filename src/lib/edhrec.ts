import type { ResolvedEntry } from "./types";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[',.":!?]/g, "")
    .replace(/\s+\/\/\s+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

export type CommanderLink = {
  name: string;
  url: string;
};

export function detectCommanders(entries: ResolvedEntry[]): CommanderLink[] {
  const seen = new Set<string>();
  const links: CommanderLink[] = [];
  for (const entry of entries) {
    const card = entry.card;
    if (!card) continue;
    const typeLine = card.type_line ?? "";
    const isLegendaryCreature = /Legendary/.test(typeLine) && /Creature/.test(typeLine);
    const isPlaneswalkerCommander =
      /Legendary/.test(typeLine) &&
      /Planeswalker/.test(typeLine) &&
      /can be your commander/i.test(card.type_line ?? "");
    if (!isLegendaryCreature && !isPlaneswalkerCommander) continue;
    const key = card.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({
      name: card.name,
      url: `https://edhrec.com/commanders/${slugify(card.name)}`,
    });
  }
  return links.sort((a, b) => a.name.localeCompare(b.name));
}
