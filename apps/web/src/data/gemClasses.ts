// Which class tab a skill gem goes under, like the game's skill gem window.
// The game files name skill icons after the class (SorceressSpark, MercClusterGrenade, BruteBoneshatter);
// gems without that hint go by the weapon they need.
import type { GemInfo } from "@voe/engine/worker-client";

export const GEM_CLASSES = ["Warrior", "Duelist", "Mercenary", "Ranger", "Huntress", "Shadow", "Monk", "Sorceress", "Witch", "Druid"] as const;
export type GemClass = (typeof GEM_CLASSES)[number] | "General";

const ICON_PREFIX: [RegExp, GemClass][] = [
  [/^(Sorceress|Sorc)/i, "Sorceress"],
  [/^Witch/i, "Witch"],
  [/^(Warrior|Brute)/i, "Warrior"],
  [/^Merc/i, "Mercenary"],
  [/^Ranger/i, "Ranger"],
  [/^Huntress/i, "Huntress"],
  [/^Monk/i, "Monk"],
  [/^(Druid|Shaman)/i, "Druid"],
  [/^Duelist/i, "Duelist"],
  [/^Shadow/i, "Shadow"],
];

const WEAPON: [RegExp, GemClass][] = [
  [/Crossbow/, "Mercenary"],
  [/Sword|Flail/, "Duelist"],
  [/Dagger|Claw/, "Shadow"],
  [/Mace|Shield/, "Warrior"],
  [/Spear/, "Huntress"],
  [/Quarterstaff|Unarmed/, "Monk"],
  [/Talisman/, "Druid"],
  [/\bBow\b/, "Ranger"],
];

export function gemClass(g: GemInfo): GemClass {
  const file = (g.icon ?? "").split("/").pop() ?? "";
  for (const [re, c] of ICON_PREFIX) if (re.test(file)) return c;
  for (const [re, c] of WEAPON) if (g.weapons && re.test(g.weapons)) return c;
  const tags = g.tags ?? "";
  if (/Minion|Persistent.*Chaos|Curse/.test(tags) && /Minion/.test(tags)) return "Witch";
  if (/Shapeshift|Bear|Wolf|Wyvern/.test(tags)) return "Druid";
  return "General";
}
