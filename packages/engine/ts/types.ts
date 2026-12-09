// JSON shapes returned by lua/VoeApi.lua. Keep in sync with api.snapshot().
export interface ItemSummary {
  slot: string;
  id: number;
  name: string;
  rarity: string;
  base: string;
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
  className: string;
  ascendancyName: string;
  treeVersion: string;
  allocatedNodes: number[];
  items: ItemSummary[];
  skills: SkillGroupSummary[];
  stats: Stats;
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
