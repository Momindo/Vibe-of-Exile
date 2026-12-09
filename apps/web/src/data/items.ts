// The item database (built by packages/engine/scripts/build-item-db.mjs) and helpers around it.
import type { DatabaseItem, ItemDatabase, ItemInfo } from "@voe/engine/worker-client";

const ICON_BASE: string = import.meta.env.VITE_ICON_BASE ?? "https://repoe-fork.github.io/poe2/";

export function iconUrl(icon?: string): string | undefined {
  return icon ? ICON_BASE + icon : undefined;
}

let dbPromise: Promise<ItemDatabase> | null = null;
export function loadItemDatabase(): Promise<ItemDatabase> {
  dbPromise ??= fetch(`${import.meta.env.BASE_URL}data/items.json`).then((r) => {
    if (!r.ok) throw new Error(`Item database missing (HTTP ${r.status}). Run "pnpm build:items".`);
    return r.json();
  });
  return dbPromise;
}

/** Find the art for an equipped item: by unique name, then by base type. */
export function findIcon(db: ItemDatabase | null, item: Pick<ItemInfo, "name" | "base" | "rarity">): string | undefined {
  if (!db) return undefined;
  if (item.rarity === "UNIQUE") {
    const u = db.uniques.find((x) => x.name === item.name);
    if (u?.icon) return u.icon;
  }
  return db.bases.find((x) => x.name === item.base)?.icon;
}

// Equipment slots -----------------------------------------------------------------------
const ONE_HAND = ["One Hand Mace", "One Hand Sword", "One Hand Axe", "Dagger", "Claw", "Flail", "Wand", "Sceptre", "Spear"];
const TWO_HAND = ["Two Hand Mace", "Two Hand Sword", "Two Hand Axe", "Bow", "Crossbow", "Staff", "Quarterstaff", "Talisman", "Fishing Rod"];

export interface SlotDef {
  /** PoB slot name */
  name: string;
  label: string;
  /** item types that fit */
  types: string[];
}

export const SLOTS: Record<string, SlotDef> = {
  "Weapon 1": { name: "Weapon 1", label: "Main hand", types: [...ONE_HAND, ...TWO_HAND] },
  "Weapon 2": { name: "Weapon 2", label: "Off hand", types: ["Shield", "Focus", "Quiver", ...ONE_HAND] },
  Helmet: { name: "Helmet", label: "Helmet", types: ["Helmet"] },
  "Body Armour": { name: "Body Armour", label: "Body armour", types: ["Body Armour"] },
  Gloves: { name: "Gloves", label: "Gloves", types: ["Gloves"] },
  Boots: { name: "Boots", label: "Boots", types: ["Boots"] },
  Amulet: { name: "Amulet", label: "Amulet", types: ["Amulet"] },
  "Ring 1": { name: "Ring 1", label: "Left ring", types: ["Ring"] },
  "Ring 2": { name: "Ring 2", label: "Right ring", types: ["Ring"] },
  Belt: { name: "Belt", label: "Belt", types: ["Belt"] },
  "Flask 1": { name: "Flask 1", label: "Life flask", types: ["Flask"] },
  "Flask 2": { name: "Flask 2", label: "Mana flask", types: ["Flask"] },
  "Charm 1": { name: "Charm 1", label: "Charm", types: ["Charm"] },
  "Charm 2": { name: "Charm 2", label: "Charm", types: ["Charm"] },
  "Charm 3": { name: "Charm 3", label: "Charm", types: ["Charm"] },
};

/** Types shown as filter chips in the item browser, grouped. */
export const TYPE_GROUPS: { label: string; types: string[] }[] = [
  { label: "One-handed", types: ONE_HAND },
  { label: "Two-handed", types: TWO_HAND },
  { label: "Off hand", types: ["Shield", "Focus", "Quiver"] },
  { label: "Armour", types: ["Helmet", "Body Armour", "Gloves", "Boots"] },
  { label: "Jewellery", types: ["Amulet", "Ring", "Belt"] },
  { label: "Flasks & charms", types: ["Flask", "Charm"] },
  { label: "Jewels", types: ["Jewel"] },
];

// Derived numbers for sorting and display -------------------------------------------------
export function weaponDps(item: ItemInfo): number {
  const w = item.weapon;
  if (!w?.AttackRate) return 0;
  let avg = 0;
  for (const t of ["Physical", "Fire", "Cold", "Lightning", "Chaos"]) {
    avg += ((w[`${t}Min`] ?? 0) + (w[`${t}Max`] ?? 0)) / 2;
  }
  return avg * w.AttackRate;
}

export function totalDefence(item: ItemInfo): number {
  const a = item.armour;
  return a ? (a.Armour ?? 0) + (a.Evasion ?? 0) + (a.EnergyShield ?? 0) : 0;
}

export type SortKey = "name" | "level" | "dps" | "defence";

export function sortItems(items: DatabaseItem[], key: SortKey): DatabaseItem[] {
  const by: Record<SortKey, (a: DatabaseItem, b: DatabaseItem) => number> = {
    name: (a, b) => a.name.localeCompare(b.name),
    level: (a, b) => a.req.level - b.req.level || a.name.localeCompare(b.name),
    dps: (a, b) => weaponDps(b) - weaponDps(a),
    defence: (a, b) => totalDefence(b) - totalDefence(a),
  };
  return [...items].sort(by[key]);
}

export const RARITY_TEXT: Record<string, string> = {
  NORMAL: "text-[#c8c8c8]",
  MAGIC: "text-[#8888ff]",
  RARE: "text-[#e3cb5c]",
  UNIQUE: "text-unique",
  RELIC: "text-[#82ad6a]",
};
export const RARITY_BORDER: Record<string, string> = {
  NORMAL: "border-[#6b6b6b]",
  MAGIC: "border-[#4f4fbf]",
  RARE: "border-[#b3b34d]",
  UNIQUE: "border-[#c87a3a]",
  RELIC: "border-[#82ad6a]",
};
