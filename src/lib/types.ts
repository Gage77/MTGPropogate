export type Finish = "nonfoil" | "foil" | "etched";

export type Condition = "NM" | "LP" | "MP" | "HP" | "DMG";

export type DeckSection =
  | "mainboard"
  | "sideboard"
  | "commander"
  | "companion"
  | "maybeboard";

export type PrintingMode = "default" | "cheapest";

export type ParsedEntry = {
  quantity: number;
  name: string;
  setCode?: string;
  collectorNumber?: string;
  finish?: Finish;
  condition?: Condition;
  language?: string;
  section?: DeckSection;
};

export type ScryfallCard = {
  id: string;
  oracle_id?: string;
  name: string;
  set: string;
  set_name: string;
  collector_number: string;
  rarity: string;
  mana_cost?: string;
  cmc?: number;
  type_line?: string;
  colors?: string[];
  color_identity?: string[];
  image_uris?: {
    small?: string;
    normal?: string;
    large?: string;
    art_crop?: string;
  };
  card_faces?: Array<{
    name: string;
    image_uris?: ScryfallCard["image_uris"];
    mana_cost?: string;
    type_line?: string;
  }>;
  prices?: {
    usd?: string | null;
    usd_foil?: string | null;
    usd_etched?: string | null;
  };
  scryfall_uri?: string;
  legalities?: Record<string, string>;
};

export type ResolvedEntry = {
  input: ParsedEntry;
  card?: ScryfallCard;
  error?: string;
};

export type Collection = {
  entries: ResolvedEntry[];
  createdAt: string;
};
