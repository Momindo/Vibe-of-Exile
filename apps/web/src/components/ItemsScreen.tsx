import { useState } from "react";
import type { DatabaseItem, EquippedItem } from "@voe/engine/worker-client";
import { RARITY_TEXT, SLOTS, findIcon } from "../data/items";
import { itemShortfalls } from "../data/requirements";
import { engine, useBuild } from "../store";
import { ItemBrowser, useItemDatabase } from "./ItemBrowser";
import { ItemCard, Sockets } from "./ItemCard";
import { ItemEditor } from "./ItemEditor";
import { ItemIcon } from "./ItemIcon";

/** Where each slot sits on the 12-column paper doll, laid out like the in-game inventory. */
const LAYOUT: { slot: string; col: string; row: string }[] = [
  { slot: "Weapon 1", col: "2 / 4", row: "1 / 5" },
  { slot: "Helmet", col: "6 / 8", row: "1 / 3" },
  { slot: "Weapon 2", col: "10 / 12", row: "1 / 5" },
  { slot: "Amulet", col: "8", row: "3" },
  { slot: "Ring 1", col: "5", row: "4" },
  { slot: "Body Armour", col: "6 / 8", row: "3 / 6" },
  { slot: "Ring 2", col: "8", row: "4" },
  { slot: "Gloves", col: "3 / 5", row: "5 / 7" },
  { slot: "Boots", col: "9 / 11", row: "5 / 7" },
  { slot: "Belt", col: "6 / 8", row: "6" },
  { slot: "Flask 1", col: "4", row: "8 / 10" },
  { slot: "Flask 2", col: "9", row: "8 / 10" },
];
const CHARMS = ["Charm 1", "Charm 2", "Charm 3"];

type Editing = { raw: string; slot?: string } | { paste: true; slot?: string };

/** Step 2: like the game, the inventory sits on the right; the item database and crafting on the left. */
export function ItemsScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const { db } = useItemDatabase();
  const [slot, setSlot] = useState<string | undefined>("Weapon 1");
  const [picked, setPicked] = useState<DatabaseItem | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  if (!snapshot) return null;

  const bySlot = new Map(snapshot.items.map((it) => [it.slot, it]));
  const equipped = slot ? bySlot.get(slot) : undefined;

  /** the slot an item goes to: the selected one if it fits, else the first empty fitting slot */
  const targetSlot = (item: Pick<DatabaseItem, "type">) => {
    if (slot && SLOTS[slot]?.types.includes(item.type)) return slot;
    const fits = Object.values(SLOTS).filter((s) => s.types.includes(item.type)).map((s) => s.name);
    return fits.find((s) => !bySlot.has(s)) ?? fits[0];
  };

  const equipRaw = async (raw: string, type: string) => {
    const target = targetSlot({ type });
    if (await apply(() => engine.equipItem(raw, target))) {
      if (target) setSlot(target);
      setPicked(null);
      setEditing(null);
    }
  };
  const equip = (item: DatabaseItem) => equipRaw(item.raw, item.type);

  const pickedTarget = picked ? targetSlot(picked) : undefined;
  const replacing = pickedTarget ? bySlot.get(pickedTarget) : undefined;
  const slotSel = (s: string) => {
    setSlot(s === slot ? undefined : s);
    setPicked(null);
  };

  const slotProps = (s: string) => {
    const item = bySlot.get(s);
    return {
      name: s,
      item,
      icon: item ? findIcon(db, item) : undefined,
      ghost: ghostIcon(db, s),
      selected: s === slot,
      short: item ? itemShortfalls(item, snapshot).length > 0 : false,
      runeArt: db?.runeArt,
      onClick: () => slotSel(s),
    };
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2">
      {editing ? (
        "paste" in editing ? (
          <PasteItem onRead={(raw) => setEditing({ raw, slot: editing.slot })} onClose={() => setEditing(null)} />
        ) : (
          <ItemEditor
            raw={editing.raw}
            slotFor={(type) => (editing.slot && SLOTS[editing.slot]?.types.includes(type) ? editing.slot : targetSlot({ type }))}
            onClose={() => setEditing(null)}
            onEquip={async (item, to) => {
              if (await apply(() => engine.equipItem(item.raw, to))) {
                setEditing(null);
                setPicked(null);
                if (to) setSlot(to);
              }
            }}
          />
        )
      ) : (
        <ItemBrowser slot={slot} onClearSlot={() => setSlot(undefined)} selected={picked} onSelect={setPicked} onEquip={equip} />
      )}

      {/* The game's inventory window ------------------------------------------------------- */}
      <section aria-label="Inventory" className="flex w-[440px] flex-none flex-col overflow-hidden rounded-md border border-[#4a3d22] bg-[#0b0a08] shadow-[0_0_0_1px_#000,0_10px_30px_rgba(0,0,0,.6)]">
        <div className="relative flex h-[46px] flex-none items-center justify-center border-b border-[#4a3d22] bg-[linear-gradient(#2a2318,#120f0a)]">
          <div className="absolute inset-x-6 top-1/2 h-px bg-[linear-gradient(90deg,transparent,#6b5628,transparent)]" />
          <span className="relative rounded-sm border border-[#8a6d33] bg-[linear-gradient(#3a2f1c,#1a150d)] px-6 py-1 font-display text-[15px] font-bold uppercase tracking-[.22em] text-[#e8cf8e] shadow-[0_0_12px_rgba(0,0,0,.8)]">
            Inventory
          </span>
          <button
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-[#4a3d22] bg-[#15120c] px-2 py-0.5 text-[11px] font-semibold text-[#d9c08a] hover:border-gold-400"
            onClick={() => setEditing({ paste: true, slot })}
            title="Paste an item copied in game with Ctrl+C"
          >
            Paste item
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="relative flex-none bg-[radial-gradient(ellipse_at_50%_30%,#2b2a26,#14130f_55%,#090807)] px-3 py-4">
            <div className="pointer-events-none absolute inset-0 opacity-[.35] [background:repeating-linear-gradient(115deg,transparent_0_14px,rgba(255,255,255,.015)_14px_15px)]" />
            <div className="relative grid grid-cols-[repeat(12,31px)] justify-center gap-[3px]" style={{ gridTemplateRows: "repeat(9, 31px)" }}>
              {LAYOUT.map(({ slot: s, col, row }) => (
                <Slot key={s} {...slotProps(s)} style={{ gridColumn: col, gridRow: row }} />
              ))}
              <div className="flex items-center justify-center gap-[3px]" style={{ gridColumn: "5 / 9", gridRow: "8 / 10" }}>
                {CHARMS.map((s) => (
                  <Slot key={s} {...slotProps(s)} style={{ width: 36, height: 54 }} />
                ))}
              </div>
            </div>
          </div>

          {/* What's selected: a database pick, or what's in the slot */}
          <div className="flex flex-col gap-2 border-t border-[#4a3d22] bg-[#0c0b09] p-2.5">
            {picked ? (
              <>
                <div className="text-xs text-[#bfe0ff]">
                  {replacing ? <>Replaces <b>{replacing.name}</b> in {SLOTS[pickedTarget!]?.label}</> : <>Goes in {SLOTS[pickedTarget!]?.label ?? "an empty slot"}</>}
                </div>
                <ItemCard item={picked} icon={picked.icon} snapshot={snapshot} runeArt={db?.runeArt} />
                <div className="flex gap-1.5">
                  <button className="btn btn-gold flex-1" disabled={busy} onClick={() => equip(picked)}>
                    Equip{pickedTarget ? ` in ${SLOTS[pickedTarget]?.label}` : ""}
                  </button>
                  <button className="btn" disabled={busy} onClick={() => setEditing({ raw: picked.raw, slot: pickedTarget })}>
                    {picked.rarity === "UNIQUE" ? "Add runes" : "Craft"}
                  </button>
                  <button className="btn" onClick={() => setPicked(null)}>Close</button>
                </div>
              </>
            ) : equipped ? (
              <>
                <ItemCard item={equipped} icon={findIcon(db, equipped)} snapshot={snapshot} runeArt={db?.runeArt} />
                <div className="flex gap-1.5">
                  <button className="btn btn-gold flex-1" disabled={busy} onClick={() => setEditing({ raw: equipped.raw, slot: equipped.slot })}>
                    Edit item
                  </button>
                  <button className="btn" disabled={busy} onClick={() => apply(() => engine.unequip(equipped.slot))}>
                    Remove
                  </button>
                </div>
              </>
            ) : (
              <p className="rounded-md border border-dashed border-[#3a3326] p-4 text-center text-ink-400">
                {slot ? <>Nothing in {SLOTS[slot]?.label}. Pick an item from the database, craft one, or paste one from the game.</> : "Pick a slot, or browse every item on the left."}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** Paste item text copied in game (Ctrl+C on an item) or from Path of Building. */
function PasteItem({ onRead, onClose }: { onRead: (raw: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const read = (raw: string) => {
    if (!raw.trim()) return;
    engine.itemEditor(raw).then(() => onRead(raw), (e: Error) => setError(e.message));
  };
  return (
    <section className="panel min-w-0 flex-1">
      <div className="panel-head">
        Paste item
        <span className="flex-1" />
        <button className="btn min-h-[24px]" onClick={onClose}>Back to items</button>
      </div>
      <div className="flex flex-col gap-2 p-3">
        <p className="text-ink-300">Hover an item in game and press <b>Ctrl+C</b>, then paste it here. Path of Building item text works too. You can change every stat after.</p>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => (setText(e.target.value), setError(undefined))}
          onPaste={(e) => read(e.clipboardData.getData("text"))}
          rows={16}
          aria-label="Item text"
          placeholder={"Item Class: Belts\nRarity: Rare\nGolem Cord\nHeavy Belt\n--------\n+73 to maximum Life"}
          className="field h-auto w-full resize-y py-2 font-mono text-[12.5px] leading-5"
        />
        {error && <p className="rounded border border-[#6b2a22] bg-danger-bg p-2 text-danger-fg">{error}</p>}
        <button className="btn btn-gold self-start" disabled={!text.trim()} onClick={() => read(text)}>Read item</button>
      </div>
    </section>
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
  runeArt,
  style,
  onClick,
}: {
  name: string;
  item?: EquippedItem;
  icon?: string;
  ghost?: string;
  selected: boolean;
  short: boolean;
  runeArt?: Record<string, string>;
  style: React.CSSProperties;
  onClick: () => void;
}) {
  const label = SLOTS[name]?.label ?? name;
  const ring = short
    ? "border-danger shadow-[0_0_10px_rgba(255,90,71,.5)]"
    : selected
      ? "border-gold-300 shadow-[0_0_12px_rgba(240,203,122,.45)]"
      : "border-[#3b3327] hover:border-[#8a6d33]";
  const glow = item ? RARITY_GLOW[item.rarity] ?? "" : "";
  const runes = item?.runes ?? [];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${label}: ${item ? item.name : "empty"}${short ? ", requirement not met" : ""}`}
      title={item ? `${item.name}${short ? " (requirements not met)" : ""}` : label}
      className={`relative flex items-center justify-center rounded-[3px] border-2 p-0 ${ring} ${glow || "bg-[radial-gradient(circle_at_50%_45%,#1a1915,#070706_80%)]"} shadow-[inset_0_0_14px_rgba(0,0,0,.95)]`}
      style={style}
    >
      {item ? (
        <ItemIcon icon={icon} alt="" rarity={item.rarity} frame={false} className="size-full p-0.5" />
      ) : ghost ? (
        <ItemIcon icon={ghost} alt="" frame={false} className="size-full p-1 opacity-[.14] grayscale" />
      ) : (
        <span className="px-0.5 text-center text-[10px] leading-tight text-ink-500">{label}</span>
      )}
      {runes.length > 0 && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
          <Sockets runes={runes} runeArt={runeArt} size={16} className="flex-wrap justify-center" />
        </span>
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

const RARITY_GLOW: Record<string, string> = {
  UNIQUE: "bg-[radial-gradient(circle_at_50%_45%,#3a220f,#070706_80%)]",
  RARE: "bg-[radial-gradient(circle_at_50%_45%,#2e2a10,#070706_80%)]",
  MAGIC: "bg-[radial-gradient(circle_at_50%_45%,#161d38,#070706_80%)]",
};
