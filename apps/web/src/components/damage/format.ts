import type { DamageType } from "@voe/engine/worker-client";

export const TYPE_COLOR: Record<DamageType, string> = {
  Physical: "#d8cfbf",
  Fire: "var(--color-fire)",
  Cold: "var(--color-cold)",
  Lightning: "var(--color-lightning)",
  Chaos: "var(--color-chaos)",
};

const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

/** Big numbers the way tools show them: 842, 12.4k, 3.21M. */
export function compact(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  if (a >= 1e9) return `${nf2.format(v / 1e9)}B`;
  if (a >= 1e6) return `${nf2.format(v / 1e6)}M`;
  if (a >= 1e4) return `${nf1.format(v / 1e3)}k`;
  if (a >= 100) return nf0.format(v);
  return nf1.format(v);
}
export const int = (v: number | undefined) => (v === undefined ? "–" : nf0.format(v));
export const dec1 = (v: number | undefined) => (v === undefined ? "–" : nf1.format(v));
export const dec2 = (v: number | undefined) => (v === undefined ? "–" : nf2.format(v));
export const pct = (v: number | undefined) => (v === undefined ? "–" : `${nf1.format(v)}%`);
/** PoB multipliers (2 = 200%) */
export const mult = (v: number | undefined) => (v === undefined ? "–" : `${nf0.format(v * 100)}%`);

export const BOSS_LABEL: Record<string, string> = {
  None: "Normal enemy",
  Boss: "Standard boss",
  Pinnacle: "Pinnacle boss",
  Uber: "Uber pinnacle boss",
};
