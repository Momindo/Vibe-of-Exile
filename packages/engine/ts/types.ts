// JSON shapes returned by lua/VoeApi.lua. Keep in sync with api.snapshot().
export interface ItemRequirements {
  level: number;
  str: number;
  dex: number;
  int: number;
}

/** An item as described by the engine: database entries and equipped items share this shape. */
export interface ItemInfo {
  name: string;
  base: string;
  type: string;
  subType?: string;
  rarity: "NORMAL" | "MAGIC" | "RARE" | "UNIQUE" | "RELIC" | string;
  req: ItemRequirements;
  implicits: string[];
  explicits: string[];
  /** local defences after mods: Armour, Evasion, EnergyShield, Ward, BlockChance */
  armour?: Record<string, number>;
  /** local weapon stats after mods: PhysicalMin/Max, FireMin/Max, ..., AttackRate, CritChance, range */
  weapon?: Record<string, number>;
  variants?: string[];
  variant?: number;
  sockets?: number;
  /** RePoE art path, e.g. Art/2DItems/.../Foo.webp (item database only) */
  icon?: string;
}

export interface DatabaseItem extends ItemInfo {
  /** PoB item text; pass to equipItem() */
  raw: string;
  implicitText?: string;
  dropLevel?: number;
}

export interface ItemDatabase {
  pobVersion: string;
  generatedAt?: string;
  uniques: DatabaseItem[];
  bases: DatabaseItem[];
  sources?: Record<string, string>;
}

export interface EquippedItem extends ItemInfo {
  slot: string;
  id: number;
  fullName: string;
}

/** @deprecated use EquippedItem */
export type ItemSummary = EquippedItem;

export interface ClassInfo {
  id: number;
  name: string;
  str: number;
  dex: number;
  int: number;
  ascendancies: { id: number; name: string }[];
}

export interface BuildWarning {
  kind: "attribute" | "level";
  /** Str | Dex | Int for attribute warnings */
  attribute?: "Str" | "Dex" | "Int";
  label: string;
  required: number;
  have: number;
  missing: number;
  /** what demands it: an item or gem name */
  source?: string;
  /** what kind of thing demands it */
  sourceType?: "item" | "gem";
  slot?: string;
}

export interface GemSummary {
  name: string;
  level: number;
  quality: number;
  enabled: boolean;
  /** false when PoB doesn't recognise the gem name */
  valid: boolean;
  support: boolean;
}

export interface SkillGroupSummary {
  index: number;
  label: string;
  enabled: boolean;
  main: boolean;
  gems: GemSummary[];
}

/** PoB output stats; keys are PoB's own output names (TotalDPS, Life, FireResist, ...). */
export type Stats = Partial<Record<string, number>>;

export interface Snapshot {
  level: number;
  classId: number;
  ascendClassId: number;
  className: string;
  ascendancyName: string;
  treeVersion: string;
  allocatedNodes: number[];
  items: EquippedItem[];
  skills: SkillGroupSummary[];
  stats: Stats;
  /** unmet requirements; show these prominently */
  warnings: BuildWarning[];
}

export interface GemInfo {
  name: string;
  support: boolean;
}

export interface GemInput {
  name: string;
  level?: number;
  quality?: number;
}
