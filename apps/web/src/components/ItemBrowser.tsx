import { useEffect, useMemo, useState } from "react";
import type { DatabaseItem, ItemDatabase } from "@voe/engine/worker-client";
import { RARITY_TEXT, SLOTS, TYPE_GROUPS, loadItemDatabase, sortItems, totalDefence, weaponDps, type SortKey } from "../data/items";
import { itemShortfalls } from "../data/requirements";
import { useBuild } from "../store";
import { ItemIcon } from "./ItemIcon";

type Rarity = "all" | "uniques" | "bases";
type AttrFilter = "str" | "dex" | "int";
const PAGE = 100;
const nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export function useItemDatabase() {
  const [db, setDb] = useState<ItemDatabase | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    loadItemDatabase().then(setDb, (e: Error) => setError(e.message));
  }, []);
  return { db, error };
}

export const itemKey = (it: DatabaseItem) => `${it.rarity}:${it.name}`;

/** Every unique and base in the game: search, filter, sort, pick, equip. */
export function ItemBrowser({
  slot,
  onClearSlot,
  selected,
  onSelect,
  onEquip,
}: {
  slot?: string;
  onClearSlot: () => void;
  selected: DatabaseItem | null;
  onSelect: (item: DatabaseItem) => void;
  onEquip: (item: DatabaseItem) => void;
}) {
  const { db, error } = useItemDatabase();
  const snapshot = useBuild((s) => s.snapshot);
  const busy = useBuild((s) => s.busy);
  const [query, setQuery] = useState("");
  const [rarity, setRarity] = useState<Rarity>("all");
  const [group, setGroup] = useState<string | null>(null);
  const [types, setTypes] = useState<string[]>([]);
  const [attrs, setAttrs] = useState<AttrFilter[]>([]);
  const [usableOnly, setUsableOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("level");
  const [limit, setLimit] = useState(PAGE);

  const slotTypes = slot ? SLOTS[slot]?.types : undefined;
  useEffect(() => {
    setTypes([]);
    setGroup(null);
    setLimit(PAGE);
  }, [slot]);

  const groupTypes = group ? TYPE_GROUPS.find((g) => g.label === group)?.types : undefined;
  const chipTypes = slotTypes ?? groupTypes;

  const results = useMemo(() => {
    if (!db) return [];
    const q = query.trim().toLowerCase();
    const pool = rarity === "uniques" ? db.uniques : rarity === "bases" ? db.bases : [...db.uniques, ...db.bases];
    const filtered = pool.filter((it) => {
      if (slotTypes && !slotTypes.includes(it.type)) return false;
      if (groupTypes && !groupTypes.includes(it.type)) return false;
      if (types.length && !types.includes(it.type)) return false;
      if (attrs.length && !attrs.every((a) => it.req[a] > 0)) return false;
      if (usableOnly && itemShortfalls(it, snapshot).length) return false;
      if (q) {
        const hay = `${it.name} ${it.base} ${it.type} ${it.implicits.join(" ")} ${it.explicits.join(" ")}`.toLowerCase();
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    return sortItems(filtered, sort);
  }, [db, query, rarity, slotTypes, groupTypes, types, attrs, usableOnly, sort, snapshot]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const reset = () => setLimit(PAGE);

  return (
    <section className="panel flex-1">
      <div className="panel-head">
        Item database
        <span className="flex-1" />
        <span className="font-sans text-xs font-medium normal-case tracking-normal text-ink-400">
          {db ? `${nf0.format(db.uniques.length)} uniques and ${nf0.format(db.bases.length)} bases from Path of Building ${db.pobVersion}` : ""}
        </span>
      </div>
      <div className="flex flex-col gap-2 border-b border-ink-700 p-2.5">
        <div className="flex flex-wrap gap-2">
          <label className="field flex flex-[1_1_220px] items-center gap-2">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
              <circle cx="7" cy="7" r="5" fill="none" stroke="var(--color-ink-400)" strokeWidth="1.6" />
              <path d="M11 11l3.5 3.5" stroke="var(--color-ink-400)" strokeWidth="1.6" />
            </svg>
            <input
              value={query}
              onChange={(e) => (setQuery(e.target.value), reset())}
              placeholder="Search names, bases or mods, e.g. spell damage"
              aria-label="Search items"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-400"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-ink-400">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="field h-8 bg-[#161a23] px-1.5">
              <option value="level">Level requirement</option>
              <option value="dps">Weapon DPS</option>
              <option value="defence">Armour / evasion / ES</option>
              <option value="name">Name</option>
            </select>
          </label>
        </div>
        {slot ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label-caps">Slot</span>
            <button className="chip" aria-pressed="true" onClick={onClearSlot} title="Show all slots">
              {SLOTS[slot]?.label ?? slot} ✕
            </button>
            {chipTypes && chipTypes.length > 1 && chipTypes.map((t) => (
              <button key={t} className="chip" aria-pressed={types.includes(t)} onClick={() => (setTypes(toggle(types, t)), reset())}>
                {t}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            <button className="chip" aria-pressed={!group} onClick={() => (setGroup(null), setTypes([]), reset())}>All</button>
            {TYPE_GROUPS.map((g) => (
              <button key={g.label} className="chip" aria-pressed={group === g.label} onClick={() => (setGroup(group === g.label ? null : g.label), setTypes([]), reset())}>
                {g.label}
              </button>
            ))}
          </div>
        )}
        {!slot && groupTypes && groupTypes.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {groupTypes.map((t) => (
              <button key={t} className="chip" aria-pressed={types.includes(t)} onClick={() => (setTypes(toggle(types, t)), reset())}>{t}</button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label-caps">Filters</span>
          {(["all", "uniques", "bases"] as const).map((r) => (
            <button key={r} className="chip" aria-pressed={rarity === r} onClick={() => (setRarity(r), reset())}>
              {r === "all" ? "Any rarity" : r === "uniques" ? "Unique" : "Bases to craft"}
            </button>
          ))}
          {(["str", "dex", "int"] as const).map((a) => (
            <button key={a} className="chip" aria-pressed={attrs.includes(a)} onClick={() => (setAttrs(toggle(attrs, a)), reset())}>
              Needs {a[0].toUpperCase() + a.slice(1)}
            </button>
          ))}
          <button className="chip" aria-pressed={usableOnly} onClick={() => (setUsableOnly(!usableOnly), reset())}>
            I meet requirements
          </button>
        </div>
      </div>

      <div role="table" aria-label="Items" className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <p className="p-4 text-danger">{error}</p>
        ) : !db ? (
          <p className="p-4 text-ink-400">Loading item database…</p>
        ) : (
          <>
            <div role="row" className="label-caps sticky top-0 z-[1] grid grid-cols-[48px_minmax(0,1.3fr)_92px_minmax(0,2fr)_72px_64px] gap-2.5 border-b border-ink-700 bg-ink-900 px-2.5 py-2">
              <span />
              <span>Item · {nf0.format(results.length)} found</span>
              <span>Requires</span>
              <span>Mods</span>
              <span className="text-right">{sort === "defence" ? "Defence" : "DPS"}</span>
              <span />
            </div>
            {results.slice(0, limit).map((it) => {
              const on = selected && itemKey(selected) === itemKey(it);
              const short = itemShortfalls(it, snapshot);
              const dps = weaponDps(it);
              const def = totalDefence(it);
              const mods = [...it.implicits, ...it.explicits];
              return (
                <div
                  key={itemKey(it)}
                  role="row"
                  onClick={() => onSelect(it)}
                  onDoubleClick={() => onEquip(it)}
                  className={`grid cursor-pointer grid-cols-[48px_minmax(0,1.3fr)_92px_minmax(0,2fr)_72px_64px] items-center gap-2.5 border-b border-ink-750 px-2.5 py-1.5 ${
                    on ? "bg-[#1b1810] shadow-[inset_2px_0_0_var(--color-gold-400)]" : "hover:bg-ink-850"
                  }`}
                >
                  <ItemIcon icon={it.icon} rarity={it.rarity} alt="" className="size-11" />
                  <div className="min-w-0">
                    <div className={`truncate font-bold ${RARITY_TEXT[it.rarity] ?? ""}`}>{it.name}</div>
                    <div className="truncate text-xs text-ink-400">{it.rarity === "UNIQUE" ? it.base : it.type}</div>
                  </div>
                  <div className="text-xs leading-snug tabular-nums">
                    <div className={short.some((s) => s.what === "Level") ? "font-bold text-[#ff7a66]" : "text-ink-300"}>Lv {it.req.level || 1}</div>
                    {(["str", "dex", "int"] as const).filter((a) => it.req[a]).map((a) => {
                      const bad = short.some((s) => s.what.toLowerCase() === a);
                      return (
                        <div key={a} className={bad ? "font-bold text-[#ff7a66]" : "text-ink-400"}>
                          {bad && "▲ "}
                          {it.req[a]} {a[0].toUpperCase() + a.slice(1)}
                        </div>
                      );
                    })}
                  </div>
                  <div className="line-clamp-2 text-xs leading-snug text-ink-300">{mods.length ? mods.join(" · ") : <span className="text-ink-400">No mods. Craft from this base.</span>}</div>
                  <div className="text-right font-bold tabular-nums text-ink-200">
                    {sort === "defence" ? (def ? nf0.format(def) : "") : dps ? nf0.format(dps) : def ? <span className="font-medium text-ink-400">{nf0.format(def)} def</span> : ""}
                  </div>
                  <button
                    className="btn min-h-7"
                    disabled={busy}
                    onClick={(e) => (e.stopPropagation(), onEquip(it))}
                  >
                    Equip
                  </button>
                </div>
              );
            })}
            {results.length > limit && (
              <button onClick={() => setLimit((l) => l + PAGE)} className="w-full py-2.5 text-xs text-gold-400 hover:underline">
                Show {Math.min(PAGE, results.length - limit)} more of {nf0.format(results.length - limit)}
              </button>
            )}
            {results.length === 0 && <p className="p-6 text-center text-ink-400">No items match. Try clearing a filter.</p>}
          </>
        )}
      </div>
    </section>
  );
}
