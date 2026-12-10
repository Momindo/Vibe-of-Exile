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
  /** gem id -> art path of the gem's item picture (supports have no skill icon) */
  gemArt?: Record<string, string>;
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
  gemId?: string;
  /** 1 Str (red), 2 Dex (green), 3 Int (blue) */
  color?: number;
  icon?: string;
  str: number;
  dex: number;
  int: number;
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
  /** what each allocated attribute node gives */
  attributeChoices: { id: number; name: string; icon?: string }[];
  points: { used: number; ascendancy: number; ascendancyMax: number };
  items: EquippedItem[];
  skills: SkillGroupSummary[];
  stats: Stats;
  /** unmet requirements; show these prominently */
  warnings: BuildWarning[];
}

export interface GemInfo {
  /** PoB gem id, e.g. Metadata/Items/Gems/SkillGemSpark */
  id: string;
  name: string;
  support: boolean;
  /** gem tier (uncut gem level band); 0 for gems you don't get from uncut gems */
  tier: number;
  /** Spell, Attack, Support, ... */
  type: string;
  tags: string;
  weapons?: string;
  str: number;
  dex: number;
  int: number;
  maxLevel: number;
  lineage?: boolean;
  spirit?: number;
  /** sprite key in the gem art sheet */
  icon?: string;
  /** key of the header art in the gem art backgrounds */
  art?: string;
  description?: string;
  /** 1 Str, 2 Dex, 3 Int */
  color?: number;
}

/** PoB's gem tooltip: lines carry PoB colour codes (^7, ^xRRGGBB). */
export interface GemTooltip {
  lines: { size?: number; text?: string; sep?: boolean }[];
  description?: string;
}

export interface TreeNode {
  id: number;
  x: number;
  y: number;
  type: "Normal" | "Notable" | "Keystone" | "Socket" | "ClassStart" | "AscendClassStart" | "Mastery" | string;
  name: string;
  stats: string[];
  icon?: string;
  /** ascendancy name for ascendancy nodes */
  asc?: string;
  overlay?: { alloc: string; path: string; unalloc: string };
  group: number;
  orbit: number;
  angle?: number;
  /** [otherNodeId, orbit] as in the game data; orbit != 0 means an arc */
  links: [number, number][];
  /** attribute nodes: the choices */
  options?: { name: string; icon: string }[];
  socket?: boolean;
  flavour?: string[];
  classes?: string[];
}

export interface TreeBackground {
  image: string;
  x: number;
  y: number;
  width: number;
  height: number;
  active?: { width: number; height: number };
  bg?: { width: number; height: number };
}

export interface TreeLayout {
  version: string;
  orbitRadii: number[];
  bounds: [number, number, number, number];
  nodes: TreeNode[];
  groups: { id: number; x: number; y: number }[];
  classes: {
    id: number;
    name: string;
    startNodeId: number;
    background?: TreeBackground;
    ascendancies: { id: number; name: string; startNodeId: number; background?: TreeBackground }[];
  }[];
}

export interface GemInput {
  name: string;
  level?: number;
  quality?: number;
}
