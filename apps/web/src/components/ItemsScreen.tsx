import { useState } from "react";
import type { DatabaseItem, EquippedItem } from "@voe/engine/worker-client";
import { RARITY_TEXT, SLOTS, findIcon } from "../data/items";
import { itemShortfalls } from "../data/requirements";
import { engine, useBuild } from "../store";
import { ItemBrowser, useItemDatabase } from "./ItemBrowser";
import { ItemCard } from "./ItemCard";
import { ItemIcon } from "./ItemIcon";

/** Where each slot sits on the 8-column paper doll, like the in-game inventory. */
const LAYOUT: { slot: string; col: string; row: string }[] = [
  { slot: "Weapon 1", col: "1 / 3", row: "1 / 5" },
  { slot: "Helmet", col: "4 / 6", row: "1 / 3" },
  { slot: "Amulet", col: "6", row: "2" },
  { slot: "Weapon 2", col: "7 / 9", row: "1 / 5" },
  { slot: "Ring 1", col: "3", row: "4" },
  { slot: "Body Armour", col: "4 / 6", row: "3 / 6" },
  { slot: "Ring 2", col: "6", row: "4" },
  { slot: "Gloves", col: "1 / 3", row: "5 / 7" },
  { slot: "Boots", col: "7 / 9", row: "5 / 7" },
  { slot: "Belt", col: "4 / 6", row: "6" },
  { slot: "Flask 1", col: "2", row: "8" },
  { slot: "Flask 2", col: "3", row: "8" },
  { slot: "Charm 1", col: "5", row: "8" },
  { slot: "Charm 2", col: "6", row: "8" },
  { slot: "Charm 3", col: "7", row: "8" },
];

/** Step 2: game-style inventory on the left, the item database on the right. */
export function ItemsScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const { db } = useItemDatabase();
  const [slot, setSlot] = useState<string | undefined>("Weapon 1");
  const [picked, setPicked] = useState<DatabaseItem | null>(null);
  if (!snapshot) return null;

  const bySlot = new Map(snapshot.items.map((it) => [it.slot, it]));
  const equipped = slot ? bySlot.get(slot) : undefined;

  /** the slot an item goes to: the selected one if it fits, else the first empty fitting slot */
  const targetSlot = (item: DatabaseItem) => {
    if (slot && SLOTS[slot]?.types.includes(item.type)) return slot;
    const fits = Object.values(SLOTS).filter((s) => s.types.includes(item.type)).map((s) => s.name);
    return fits.find((s) => !bySlot.has(s)) ?? fits[0];
  };

  const equip = async (item: DatabaseItem) => {
    const target = targetSlot(item);
    if (await apply(() => engine.equipItem(item.raw, target))) {
      if (target) setSlot(target);
      setPicked(null);
    }
  };

  const pickedTarget = picked ? targetSlot(picked) : undefined;
  const replacing = pickedTarget ? bySlot.get(pickedTarget) : undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2">
      <section className="panel w-[390px] flex-none">
        <div className="panel-head">
          Inventory
          <span className="flex-1" />
          <span className="font-sans text-xs font-medium normal-case tracking-normal text-ink-400">Click a slot to filter the database</span>
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-3">
          <div
            className="grid grid-cols-8 gap-1.5 rounded-md border border-[#2a2618] bg-[radial-gradient(ellipse_at_50%_35%,#1a1812,#0b0d12_75%)] p-3"
            style={{ gridTemplateRows: "repeat(5,40px) 40px 8px 40px" }}
          >
            {LAYOUT.map(({ slot: s, col, row }) => (
              <Slot
                key={s}
                name={s}
                item={bySlot.get(s)}
                icon={bySlot.get(s) ? findIcon(db, bySlot.get(s)!) : undefined}
                ghost={ghostIcon(db, s)}
                selected={s === slot}
                short={bySlot.get(s) ? itemShortfalls(bySlot.get(s)!, snapshot).length > 0 : false}
                style={{ gridColumn: col, gridRow: row }}
                onClick={() => setSlot(s === slot ? undefined : s)}
              />
            ))}
          </div>

          {picked ? (
            <div className="flex flex-col gap-2 rounded-md border border-[#23415e] bg-[#0f1620] p-2.5">
              <div className="text-xs text-[#bfe0ff]">
                {replacing ? <>Replaces <b>{replacing.name}</b> in {SLOTS[pickedTarget!]?.label}</> : <>Goes in {SLOTS[pickedTarget!]?.label ?? "an empty slot"}</>}
              </div>
              <ItemCard item={picked} icon={picked.icon} snapshot={snapshot} />
              <div className="flex gap-1.5">
                <button className="btn btn-gold flex-1" disabled={busy} onClick={() => equip(picked)}>
                  Equip{pickedTarget ? ` in ${SLOTS[pickedTarget]?.label}` : ""}
                </button>
                <button className="btn" onClick={() => setPicked(null)}>Close</button>
              </div>
            </div>
          ) : equipped ? (
            <div className="flex flex-col gap-2">
              <ItemCard item={equipped} icon={findIcon(db, equipped)} snapshot={snapshot} />
              <button className="btn" disabled={busy} onClick={() => apply(() => engine.unequip(equipped.slot))}>
                Remove from {SLOTS[equipped.slot]?.label ?? equipped.slot}
              </button>
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-ink-600 p-4 text-center text-ink-400">
              {slot ? <>Nothing in {SLOTS[slot]?.label}. Pick an item from the database.</> : "Pick a slot, or browse every item on the right."}
            </p>
          )}
        </div>
      </section>
      <ItemBrowser slot={slot} onClearSlot={() => setSlot(undefined)} selected={picked} onSelect={setPicked} onEquip={equip} />
    </div>
  );
}

/** A faded game picture of a typical item for an empty slot, like the game's inventory silhouettes. */
const GHOST_BASE: Record<string, string> = {
  "Weapon 1": "Staff", "Weapon 2": "Focus", Helmet: "Helmet", "Body Armour": "Body Armour", Gloves: "Gloves",
  Boots: "Boots", Amulet: "Amulet", "Ring 1": "Ring", "Ring 2": "Ring", Belt: "Belt",
  "Flask 1": "Flask", "Flask 2": "Flask", "Charm 1": "Charm", "Charm 2": "Charm", "Charm 3": "Charm",
};
function ghostIcon(db: ReturnType<typeof useItemDatabase>["db"], slot: string): string | undefined {
  const type = GHOST_BASE[slot];
  if (!db || !type) return undefined;
  const pool = db.bases.filter((b) => b.type === type && b.icon);
  if (slot === "Flask 2") return (pool.find((b) => /Mana/.test(b.name)) ?? pool[0])?.icon;
  if (slot === "Flask 1") return (pool.find((b) => /Life/.test(b.name)) ?? pool[0])?.icon;
  return pool[0]?.icon;
}

function Slot({
  name,
  item,
  icon,
  ghost,
  selected,
  short,
  style,
  onClick,
}: {
  name: string;
  item?: EquippedItem;
  icon?: string;
  ghost?: string;
  selected: boolean;
  short: boolean;
  style: React.CSSProperties;
  onClick: () => void;
}) {
  const label = SLOTS[name]?.label ?? name;
  const border = short ? "border-2 border-danger" : selected ? "border-2 border-gold-400" : "border border-[#2a3140] hover:border-gold-500";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${label}: ${item ? item.name : "empty"}${short ? ", requirement not met" : ""}`}
      title={item ? `${item.name}${short ? " (requirements not met)" : ""}` : label}
      className={`relative flex items-center justify-center rounded p-0 ${border} ${
        item ? "bg-[radial-gradient(circle_at_50%_40%,#1d1a12,#0b0d12)]" : "bg-[repeating-linear-gradient(45deg,#0e1117_0_6px,#11141b_6px_12px)]"
      }`}
      style={style}
    >
      {item ? (
        <ItemIcon icon={icon} alt="" rarity={item.rarity} frame={false} className="size-full p-0.5" />
      ) : (
        ghost ? (
          <ItemIcon icon={ghost} alt="" frame={false} className="size-full p-1 opacity-[.18] grayscale" />
        ) : (
          <span className="px-0.5 text-center text-[10px] leading-tight text-ink-500">{label}</span>
        )
      )}
      {item && <span className={`sr-only ${RARITY_TEXT[item.rarity] ?? ""}`}>{item.name}</span>}
      {short && (
        <span aria-hidden className="absolute -right-1.5 -top-1.5 flex size-[18px] items-center justify-center rounded-full bg-danger text-xs font-extrabold text-[#1a0705]">
          !
        </span>
      )}
    </button>
  );
}
