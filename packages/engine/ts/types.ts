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
  /** how many rune sockets this base can have */
  socketLimit?: number;
  /** rune / soul core / idol name in each socket ("None" when empty) */
  runes?: string[];
  /** what the socketed runes add */
  runeLines?: string[];
  quality?: number;
  /** RePoE art path, e.g. Art/2DItems/.../Foo.webp (item database only) */
  icon?: string;
}

/** One affix slot in the editor: a PoB mod id and its roll (0 = worst, 1 = best). */
export interface AffixChoice {
  modId: string;
  range: number;
}

/** A stat that can roll on a base, with its tiers best first. */
export interface AffixSeries {
  type: "Prefix" | "Suffix";
  group?: string;
  /** e.g. "+# to maximum Life" */
  label: string;
  tiers: { id: string; tier: number; level: number; affix: string; text: string }[];
}

/** A rune, soul core, idol or other augment and what it adds to this kind of item. */
export interface RuneOption {
  name: string;
  type: "Rune" | "SoulCore" | "Idol" | "AbyssalEye" | string;
  lines: string[];
  level: number;
}

export interface ItemEditorState {
  item: DatabaseItem;
  base: string;
  rarity: string;
  name?: string;
  quality: number;
  crafted: boolean;
  /** false for uniques and items with no affix pool */
  canCraft: boolean;
  prefixes: (AffixChoice | false)[];
  suffixes: (AffixChoice | false)[];
  implicits: string[];
  /** free-text mod lines (pasted mods, or stats typed in) */
  custom: string[];
  sockets: number;
  socketLimit: number;
  runes: string[];
  pools: { prefix: AffixSeries[]; suffix: AffixSeries[] };
  runeOptions: RuneOption[];
}

export interface CraftSpec {
  base: string;
  rarity: string;
  name?: string;
  quality?: number;
  prefixes?: (AffixChoice | false)[];
  suffixes?: (AffixChoice | false)[];
  implicits?: string[];
  custom?: string[];
  sockets?: number;
  runes?: string[];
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
  /** rune / soul core / idol name -> art path */
  runeArt?: Record<string, string>;
}

export interface EquippedItem extends ItemInfo {
  slot: string;
  id: number;
  fullName: string;
  /** PoB item text, for the item editor */
  raw: string;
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
  /** lowest gem level allowed (the skill's tier) */
  minLevel: number;
  tier: number;
  /** character level this gem level needs */
  levelReq: number;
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
  /** counted in PoB's Full DPS */
  includeInFullDPS: boolean;
  gems: GemSummary[];
}

/** PoB output stats; keys are PoB's own output names (TotalDPS, Life, FireResist, ...). */
export type Stats = Partial<Record<string, number>>;

export interface TreeConversion {
  from: string;
  to: string;
  /** allocated passives that carried over */
  kept: number;
  /** allocated passives that were dropped: gone from the tree, now a different passive, or cut off from the rest */
  removed: { id: number; name: string; reason: "removed" | "changed" | "disconnected"; newName?: string }[];
}

export interface Snapshot {
  level: number;
  classId: number;
  ascendClassId: number;
  className: string;
  ascendancyName: string;
  treeVersion: string;
  /** set when the last imported build was saved on an older passive tree and was moved to the current one */
  treeConversion?: TreeConversion | null;
  allocatedNodes: number[];
  /** what each allocated attribute node gives */
  attributeChoices: { id: number; name: string; icon?: string }[];
  points: { used: number; ascendancy: number; ascendancyMax: number };
  items: EquippedItem[];
  skills: SkillGroupSummary[];
  stats: Stats;
  /** the main skill's damage as PoB calculates it; null without an active skill */
  damage: DamageDetail | null;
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
  /** lowest gem level: a skill's tier (tier V gems start at level 5) */
  minLevel: number;
  /** character level needed for each gem level, index 0 = gem level 1 */
  levelReqs: number[];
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
  /** class or ascendancy name -> the version of this node that class gets (shared start areas differ per class) */
  variants?: Record<string, { name: string; stats: string[]; icon?: string }>;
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

export type DamageType = "Physical" | "Fire" | "Cold" | "Lightning" | "Chaos";

/** One damage type of a hit, after enemy mitigation (PoB's "effective" numbers). */
export interface DamageTypePart {
  type: DamageType;
  min: number;
  max: number;
  /** average non-crit hit of this type */
  average: number;
  /** average crit of this type */
  crit?: number;
  /** share of the average hit, 0..1 */
  share: number;
  /** what the enemy lets through (resistance, armour, taken modifiers), 1 = all */
  effMult?: number;
}

/** PoB's sidebar pickers for the main skill. */
export interface MainSkillChoices {
  group: number;
  groupLabel: string;
  skills: string[];
  skill: number;
  icon?: string;
  gemId?: string;
  parts?: string[];
  part?: number;
  statSets?: string[];
  statSet?: number;
  stages?: number;
  stagesMax?: number;
  mines?: number;
  minions?: { id: string; name: string }[];
  minion?: string;
}

export type SkillOptionKey = "skill" | "part" | "statSet" | "stages" | "mines" | "minion";

export interface DamageDetail {
  name: string;
  /** minion name when the damage is a minion's */
  minion?: string;
  partName?: string;
  flags: Partial<Record<string, boolean>>;
  choices: MainSkillChoices | null;
  /** PoB output numbers for the main skill (TotalDPS, CombinedDPS, AverageHit, CritChance, IgniteDPS, ...) */
  stats: Stats;
  full: { FullDPS?: number; FullDotDPS?: number };
  types: DamageTypePart[];
  /** attacks: per-weapon numbers */
  hands: { key: string; label: string; stats: Stats; types: DamageTypePart[]; breakdowns: Record<string, string[]> }[];
  /** PoB's own calculation steps (lines with PoB colour codes), by output name or damage type */
  breakdowns: Record<string, string[]>;
  enemy: { level?: number; boss: string; resist: Partial<Record<DamageType, number>> };
}

export interface SkillDps {
  index: number;
  label: string;
  icon?: string;
  /** everything PoB's Full DPS would count for this group (hits, DoT, ailments) */
  total: number;
  dot: number;
  parts: { name: string; dps: number; count: number; part?: string }[];
}

export interface ConfigOption {
  var: string;
  type: "check" | "count" | "integer" | "countAllowZero" | "float" | "list" | string;
  /** may contain PoB colour codes */
  label: string;
  tooltip?: string;
  value?: boolean | number | string;
  default?: boolean | number | string;
  placeholder?: number | string;
  list?: { value: number | string; label: string }[];
  changed: boolean;
}

export interface ConfigSection {
  title: string;
  options: ConfigOption[];
}
