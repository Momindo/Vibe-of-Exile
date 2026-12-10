// Which PoB output stats we show, and how. Keys are PoB's own output names.
export type StatFormat = "int" | "dec1" | "dec2" | "pct" | "mult";

export interface StatDef {
  key: string;
  label: string;
  format: StatFormat;
  color?: string;
  /** false when a lower number is better (none yet, kept for clarity) */
  higherIsBetter?: boolean;
  /** hide the row when the value is zero */
  hideZero?: boolean;
}

export interface StatGroup {
  title: string;
  stats: StatDef[];
}

export const STAT_GROUPS: StatGroup[] = [
  {
    title: "Offence",
    stats: [
      { key: "CombinedDPS", label: "Total DPS", format: "dec1", color: "text-gold-300" },
      { key: "TotalDPS", label: "Hit DPS", format: "dec1" },
      { key: "TotalDot", label: "Damage over time DPS", format: "dec1", hideZero: true },
      { key: "IgniteDPS", label: "Ignite DPS", format: "dec1", color: "text-fire", hideZero: true },
      { key: "BleedDPS", label: "Bleed DPS", format: "dec1", hideZero: true },
      { key: "PoisonDPS", label: "Poison DPS", format: "dec1", color: "text-chaos", hideZero: true },
      { key: "AverageHit", label: "Average hit", format: "dec1" },
      { key: "Speed", label: "Uses per second", format: "dec1" },
      { key: "HitChance", label: "Hit chance", format: "pct" },
      { key: "CritChance", label: "Critical hit chance", format: "pct" },
      { key: "CritMultiplier", label: "Critical damage multiplier", format: "mult" },
    ],
  },
  {
    title: "Defence",
    stats: [
      { key: "Life", label: "Life", format: "int", color: "text-life" },
      { key: "EnergyShield", label: "Energy shield", format: "int", color: "text-es", hideZero: true },
      { key: "Mana", label: "Mana", format: "int", color: "text-mana" },
      { key: "Spirit", label: "Spirit", format: "int" },
      { key: "Armour", label: "Armour", format: "int", hideZero: true },
      { key: "Evasion", label: "Evasion", format: "int", hideZero: true },
      { key: "BlockChance", label: "Block chance", format: "pct", hideZero: true },
      { key: "TotalEHP", label: "Effective health", format: "int" },
      { key: "PhysicalMaximumHitTaken", label: "Max physical hit", format: "int" },
    ],
  },
  {
    title: "Resistances",
    stats: [
      { key: "FireResist", label: "Fire", format: "pct", color: "text-fire" },
      { key: "ColdResist", label: "Cold", format: "pct", color: "text-cold" },
      { key: "LightningResist", label: "Lightning", format: "pct", color: "text-lightning" },
      { key: "ChaosResist", label: "Chaos", format: "pct", color: "text-chaos" },
    ],
  },
  {
    title: "Attributes",
    stats: [
      { key: "Str", label: "Strength", format: "int" },
      { key: "Dex", label: "Dexterity", format: "int" },
      { key: "Int", label: "Intelligence", format: "int" },
    ],
  },
];

const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export function formatStat(value: number, format: StatFormat): string {
  switch (format) {
    case "int": return nf0.format(value);
    case "dec1": return nf1.format(value);
    case "dec2": return nf2.format(value);
    case "pct": return `${nf0.format(value)}%`;
    case "mult": return `${nf0.format(value * 100)}%`;
  }
}

export function formatDelta(delta: number, format: StatFormat): string {
  const sign = delta > 0 ? "+" : "−";
  return sign + formatStat(Math.abs(delta), format);
}
