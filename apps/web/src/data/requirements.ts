// Unmet requirements, derived from a snapshot. Shown on the banner, step bar, slots and meters.
import type { ItemInfo, Snapshot } from "@voe/engine/worker-client";

export type Attr = "Str" | "Dex" | "Int";
export const ATTRS: Attr[] = ["Str", "Dex", "Int"];

export interface Shortfall {
  what: "Level" | Attr;
  need: number;
  have: number;
}

/** What the character lacks to use this item. Empty when it can be used. */
export function itemShortfalls(item: Pick<ItemInfo, "req">, snapshot: Snapshot | null | undefined): Shortfall[] {
  if (!snapshot) return [];
  const out: Shortfall[] = [];
  const r = item.req;
  if (r.level > snapshot.level) out.push({ what: "Level", need: r.level, have: snapshot.level });
  for (const a of ATTRS) {
    const need = r[a.toLowerCase() as "str" | "dex" | "int"];
    const have = snapshot.stats[a] ?? 0;
    if (need > have) out.push({ what: a, need, have });
  }
  return out;
}

export interface BannerEntry {
  source: string;
  text: string;
  step: "items" | "skills";
  slot?: string;
}

/** Everything that stops a piece of the build from working, one line per item or gem. */
export function bannerEntries(snapshot: Snapshot | null): BannerEntry[] {
  if (!snapshot) return [];
  const out: BannerEntry[] = [];
  for (const item of snapshot.items) {
    for (const s of itemShortfalls(item, snapshot)) {
      out.push({ source: item.name, text: `${s.need} ${s.what}`, step: "items", slot: item.slot });
    }
  }
  for (const w of snapshot.warnings) {
    if (w.kind !== "attribute" || w.sourceType === "item") continue;
    out.push({ source: w.source ?? "Your gems", text: `${w.required} ${w.attribute}`, step: "skills" });
  }
  return out;
}

export function stepWarningCounts(snapshot: Snapshot | null): Partial<Record<string, number>> {
  const entries = bannerEntries(snapshot);
  const counts: Record<string, number> = {};
  for (const e of entries) counts[e.step] = (counts[e.step] ?? 0) + 1;
  return counts;
}

/** The highest requirement of each attribute across gear and gems. */
export function attributeNeeds(snapshot: Snapshot | null): Record<Attr, { have: number; need: number }> {
  const s = snapshot?.stats ?? {};
  const out = {} as Record<Attr, { have: number; need: number }>;
  for (const a of ATTRS) out[a] = { have: s[a] ?? 0, need: s[`Req${a}`] ?? 0 };
  return out;
}
