import { useEffect, useMemo, useState } from "react";
import type { AffixChoice, AffixSeries, CraftSpec, DatabaseItem, ItemEditorState, RuneOption } from "@voe/engine/worker-client";
import { RARITY_TEXT, SLOTS, iconUrl } from "../data/items";
import { engine, useBuild } from "../store";
import { useItemDatabase } from "./ItemBrowser";
import { ItemCard, Sockets } from "./ItemCard";
import { ItemIcon } from "./ItemIcon";

const RARITIES = [
  ["NORMAL", "Normal"],
  ["MAGIC", "Magic"],
  ["RARE", "Rare"],
] as const;
const RUNE_TYPES: Record<string, string> = { Rune: "Runes", SoulCore: "Soul cores", Idol: "Idols", AbyssalEye: "Abyssal eyes", CongealedMist: "Other" };

/** Roll a mod line like the game: "(10-20)" at 0.5 becomes 15. */
export function rollLine(text: string, range: number) {
  return text.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => {
    const lo = Number(a), hi = Number(b);
    const v = lo + (hi - lo) * range;
    return String(Number.isInteger(lo) && Number.isInteger(hi) ? Math.round(v) : Math.round(v * 100) / 100);
  });
}

/**
 * Item editor: change rarity and name, pick prefixes and suffixes by tier and roll, type in any stat,
 * and fill rune sockets with runes, soul cores and idols. PoB builds the item, so the numbers match.
 */
export function ItemEditor({
  raw,
  slotFor,
  onEquip,
  onClose,
}: {
  raw: string;
  /** where an item of this type would go */
  slotFor: (type: string) => string | undefined;
  onEquip: (item: DatabaseItem, slot?: string) => void;
  onClose: () => void;
}) {
  const snapshot = useBuild((s) => s.snapshot);
  const busy = useBuild((s) => s.busy);
  const { db } = useItemDatabase();
  const [ed, setEd] = useState<ItemEditorState | null>(null);
  const [error, setError] = useState<string>();
  const [spec, setSpec] = useState<CraftSpec | null>(null);
  const [customText, setCustomText] = useState("");
  const [preview, setPreview] = useState<DatabaseItem | null>(null);
  const [previewError, setPreviewError] = useState<string>();

  useEffect(() => {
    let live = true;
    setEd(null);
    setError(undefined);
    engine.itemEditor(raw).then(
      (e) => {
        if (!live) return;
        setEd(e);
        setSpec({
          base: e.base,
          rarity: e.rarity === "NORMAL" && e.canCraft ? "RARE" : e.rarity,
          name: e.name ?? (e.rarity === "UNIQUE" ? e.item.name : "Custom Item"),
          quality: e.quality,
          prefixes: e.prefixes,
          suffixes: e.suffixes,
          implicits: e.implicits,
          sockets: e.sockets,
          runes: e.runes,
        });
        setCustomText(e.custom.join("\n"));
        setPreview(e.item);
      },
      (err: Error) => live && setError(err.message),
    );
    return () => {
      live = false;
    };
  }, [raw]);

  // Rebuild the preview through PoB whenever a field changes.
  useEffect(() => {
    if (!spec) return;
    let live = true;
    const t = setTimeout(() => {
      engine.craftItem({ ...spec, custom: customText.split("\n") }).then(
        (item) => live && (setPreview(item), setPreviewError(undefined)),
        (err: Error) => live && setPreviewError(err.message),
      );
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [spec, customText]);

  if (error) {
    return (
      <section className="panel flex-1">
        <div className="panel-head">Edit item<span className="flex-1" /><button className="btn min-h-[24px]" onClick={onClose}>Back</button></div>
        <p className="m-3 rounded border border-[#6b2a22] bg-danger-bg p-3 text-danger-fg">{error}</p>
      </section>
    );
  }
  if (!ed || !spec) {
    return (
      <section className="panel flex-1">
        <div className="panel-head">Edit item</div>
        <p className="p-4 text-ink-400">Reading the item…</p>
      </section>
    );
  }

  const set = (patch: Partial<CraftSpec>) => setSpec((s) => (s ? { ...s, ...patch } : s));
  const slots = spec.rarity === "MAGIC" ? 1 : spec.rarity === "RARE" ? 3 : 0;
  const unique = ed.rarity === "UNIQUE";
  const chosen = (["prefixes", "suffixes"] as const).flatMap((k) =>
    (spec[k] ?? []).slice(0, slots).flatMap((a, j) => (a ? [{ key: `${k}${j}`, a }] : [])),
  );
  const baseIcon = db?.bases.find((b) => b.name === ed.base)?.icon;

  return (
    <section className="panel min-w-0 flex-1">
      <div className="panel-head">
        {unique ? "Edit unique" : "Craft item"}
        <span className="font-sans text-xs font-medium normal-case tracking-normal text-ink-400">{ed.base}</span>
        <span className="flex-1" />
        <button className="btn min-h-[24px]" onClick={onClose}>Back to items</button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
          {/* Rarity and name */}
          <div className="flex flex-wrap items-center gap-3">
            <ItemIcon icon={preview?.icon ?? baseIcon} alt="" rarity={spec.rarity} className="size-14" />
            {ed.canCraft ? (
              <div className="flex overflow-hidden rounded border border-ink-600" role="radiogroup" aria-label="Rarity">
                {RARITIES.map(([r, label]) => (
                  <button
                    key={r}
                    role="radio"
                    aria-checked={spec.rarity === r}
                    onClick={() => set({ rarity: r })}
                    className={`px-3 py-1.5 font-display text-sm font-bold uppercase tracking-[.06em] ${
                      spec.rarity === r ? `bg-[#221d12] ${RARITY_TEXT[r]}` : "bg-ink-800 text-ink-400 hover:text-ink-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <span className={`font-display text-lg font-bold ${RARITY_TEXT[ed.rarity] ?? ""}`}>{ed.item.name}</span>
            )}
            {spec.rarity === "RARE" && (
              <label className="flex items-center gap-2 text-xs text-ink-400">
                Name
                <input className="field h-8 w-48" value={spec.name ?? ""} onChange={(e) => set({ name: e.target.value })} />
              </label>
            )}
            <label className="flex items-center gap-2 text-xs text-ink-400">
              Quality
              <input
                type="number"
                min={0}
                max={20}
                className="field h-8 w-16"
                value={spec.quality ?? 0}
                onChange={(e) => set({ quality: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })}
              />
              %
            </label>
          </div>

          {ed.implicits.length > 0 && (
            <Block title="Implicit">
              {ed.implicits.map((l, i) => <div key={i} className="text-[#8fb0ff]">{l}</div>)}
            </Block>
          )}

          {slots > 0 && (
            <div className="grid gap-4 min-[1900px]:grid-cols-2">
              {(["prefixes", "suffixes"] as const).map((kind) => (
                <Block key={kind} title={kind === "prefixes" ? "Prefixes" : "Suffixes"} hint={`up to ${slots}`}>
                  {Array.from({ length: slots }, (_, i) => (
                    <AffixRow
                      key={i}
                      pool={kind === "prefixes" ? ed.pools.prefix : ed.pools.suffix}
                      value={(spec[kind] ?? [])[i] || null}
                      taken={chosen.filter((x) => x.key !== `${kind}${i}`).map((x) => x.a)}
                      onChange={(v) => {
                        const list = [...(spec[kind] ?? [])];
                        while (list.length < 3) list.push(false);
                        list[i] = v ?? false;
                        set({ [kind]: list });
                      }}
                    />
                  ))}
                </Block>
              ))}
            </div>
          )}

          <Block title={ed.canCraft ? "Your own stats" : "Stats"} hint="one per line, as the game writes them">
            <textarea
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              rows={Math.max(3, customText.split("\n").length + 1)}
              placeholder={"+80 to maximum Life\n+35% to Fire Resistance"}
              aria-label="Stats, one per line"
              className="field h-auto w-full resize-y py-2 font-mono text-[12.5px] leading-5"
            />
          </Block>

          {ed.socketLimit > 0 && (
            <Block title="Sockets" hint="runes, soul cores and idols">
              <div className="flex items-center gap-2 text-xs text-ink-400">
                Sockets
                {Array.from({ length: ed.socketLimit + 1 }, (_, n) => (
                  <button
                    key={n}
                    className="chip h-[24px] px-2"
                    aria-pressed={spec.sockets === n}
                    onClick={() => set({ sockets: n, runes: Array.from({ length: n }, (_, i) => spec.runes?.[i] ?? "None") })}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-col gap-2">
                {Array.from({ length: spec.sockets ?? 0 }, (_, i) => (
                  <RunePicker
                    key={i}
                    index={i}
                    options={ed.runeOptions}
                    runeArt={db?.runeArt}
                    value={spec.runes?.[i] ?? "None"}
                    onChange={(name) => {
                      const runes = [...(spec.runes ?? [])];
                      runes[i] = name;
                      set({ runes });
                    }}
                  />
                ))}
              </div>
            </Block>
          )}
        </div>

        {/* Preview */}
        <div className="flex w-[330px] flex-none flex-col gap-2 overflow-y-auto border-l border-ink-700 bg-[#0c0e12] p-3">
          <div className="label-caps">Preview</div>
          {preview && <ItemCard item={preview} icon={preview.icon ?? baseIcon} snapshot={snapshot} runeArt={db?.runeArt} />}
          {previewError && <p className="text-xs text-danger">{previewError}</p>}
          <button className="btn btn-gold" disabled={busy || !preview || !!previewError} onClick={() => preview && onEquip(preview, slotFor(preview.type))}>
            Equip{preview && slotFor(preview.type) ? ` in ${SLOTS[slotFor(preview.type)!]?.label ?? slotFor(preview.type)}` : ""}
          </button>
        </div>
      </div>
    </section>
  );
}

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-ink-700 bg-[#0e1117] p-2.5">
      <div className="mb-2 flex items-baseline gap-2">
        <span className="font-display text-xs font-bold uppercase tracking-[.12em] text-[#c9b27a]">{title}</span>
        {hint && <span className="text-[11px] text-ink-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** One prefix or suffix: which stat, which tier, and how well it rolled. */
function AffixRow({
  pool,
  value,
  taken,
  onChange,
}: {
  pool: AffixSeries[];
  value: AffixChoice | null;
  taken: AffixChoice[];
  onChange: (v: AffixChoice | null) => void;
}) {
  const seriesOf = useMemo(() => {
    const m = new Map<string, number>();
    pool.forEach((s, i) => s.tiers.forEach((t) => m.set(t.id, i)));
    return m;
  }, [pool]);
  const si = value ? seriesOf.get(value.modId) : undefined;
  const series = si !== undefined ? pool[si] : undefined;
  const tier = series?.tiers.find((t) => t.id === value?.modId);
  const takenGroups = new Set(taken.map((a) => pool[seriesOf.get(a.modId) ?? -1]?.group ?? `#${seriesOf.get(a.modId)}`));
  const range = value?.range ?? 0.5;

  return (
    <div className="mb-2 flex flex-col gap-1 border-b border-ink-750 pb-2 last:mb-0 last:border-0 last:pb-0">
      <div className="flex gap-1">
        <select
          className="field h-8 min-w-0 flex-1 bg-[#161a23] px-1.5"
          aria-label="Modifier"
          value={si ?? ""}
          onChange={(e) => {
            const s = pool[Number(e.target.value)];
            onChange(e.target.value === "" || !s ? null : { modId: s.tiers[0].id, range });
          }}
        >
          <option value="">— empty —</option>
          {pool.map((s, i) =>
            i === si || !takenGroups.has(s.group ?? `#${i}`) ? (
              <option key={i} value={i}>{s.label}</option>
            ) : null,
          )}
        </select>
        {series && (
          <select
            className="field h-8 w-[92px] flex-none bg-[#161a23] px-1"
            aria-label="Tier"
            value={value!.modId}
            onChange={(e) => onChange({ modId: e.target.value, range })}
          >
            {series.tiers.map((t) => (
              <option key={t.id} value={t.id}>T{t.tier} · lvl {t.level}</option>
            ))}
          </select>
        )}
      </div>
      {tier && (
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-[12.5px] text-[#8fb0ff]" title={`${tier.affix}: ${tier.text}`}>
            {rollLine(tier.text, range)}
          </span>
          {/\(-?[\d.]+--?[\d.]+\)/.test(tier.text) && (
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(range * 100)}
              onChange={(e) => onChange({ modId: tier.id, range: Number(e.target.value) / 100 })}
              aria-label="Roll"
              className="w-28 accent-[#d6a84a]"
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Choose what goes in a socket, with the game's art and what it adds to this item. */
function RunePicker({
  index,
  options,
  runeArt,
  value,
  onChange,
}: {
  index: number;
  options: RuneOption[];
  runeArt?: Record<string, string>;
  value: string;
  onChange: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [type, setType] = useState<string>("Rune");
  const current = options.find((o) => o.name === value);
  const types = [...new Set(options.map((o) => o.type))];
  const q = query.trim().toLowerCase();
  const list = options.filter((o) => (q ? `${o.name} ${o.lines.join(" ")}`.toLowerCase().includes(q) : o.type === type));

  return (
    <div className="rounded border border-ink-700 bg-[#0b0d12]">
      <button className="flex w-full items-center gap-2 p-1.5 text-left hover:bg-[#141821]" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Sockets runes={[value]} runeArt={runeArt} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-semibold text-ink-200">{current ? current.name : `Socket ${index + 1}: empty`}</span>
          {current && <span className="block truncate text-xs text-[#b9c9ff]">{current.lines.join(" · ")}</span>}
        </span>
        <span className="text-xs text-ink-400">{open ? "Close" : "Change"}</span>
      </button>
      {open && (
        <div className="border-t border-ink-700 p-1.5">
          <div className="mb-1.5 flex flex-wrap items-center gap-1">
            {types.map((t) => (
              <button key={t} className="chip h-[24px]" aria-pressed={!q && type === t} onClick={() => (setType(t), setQuery(""))}>
                {RUNE_TYPES[t] ?? t}
              </button>
            ))}
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search runes" className="field h-[24px] min-w-0 flex-1" />
          </div>
          <div className="grid max-h-[260px] grid-cols-1 gap-0.5 overflow-y-auto">
            <button className="flex items-center gap-2 rounded px-1.5 py-1 text-left text-xs text-ink-400 hover:bg-[#1c1a14]" onClick={() => (onChange("None"), setOpen(false))}>
              <Sockets runes={["None"]} size={26} /> Empty socket
            </button>
            {list.map((o) => (
              <button
                key={o.name}
                className={`flex items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-[#1c1a14] ${o.name === value ? "bg-[#2a2416]" : ""}`}
                onClick={() => (onChange(o.name), setOpen(false))}
              >
                <span className="flex size-[30px] flex-none items-center justify-center">
                  {runeArt?.[o.name] ? <img src={iconUrl(runeArt[o.name])} alt="" className="max-h-full max-w-full" loading="lazy" /> : <Sockets runes={[o.name]} size={26} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] text-ink-200">{o.name}{o.level > 0 && <span className="ml-1.5 text-[11px] text-ink-400">lvl {o.level}</span>}</span>
                  <span className="block text-xs text-[#b9c9ff]">{o.lines.join(" · ")}</span>
                </span>
              </button>
            ))}
            {list.length === 0 && <p className="p-2 text-xs text-ink-400">Nothing matches.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
