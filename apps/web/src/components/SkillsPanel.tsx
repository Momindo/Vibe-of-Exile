import { useEffect, useMemo, useState } from "react";
import type { GemInfo, GemSummary, GemTooltip, SkillGroupSummary } from "@voe/engine/worker-client";
import { spriteStyle, type ArtSet } from "../data/art";
import { iconUrl } from "../data/items";
import { GEM_CLASSES, gemClass, type GemClass } from "../data/gemClasses";
import { useItemDatabase } from "./ItemBrowser";
import { engine, useBuild } from "../store";
import { useArt } from "./tree/PassiveTree";

let gemListPromise: Promise<GemInfo[]> | null = null;
export function useGemList() {
  const [gems, setGems] = useState<GemInfo[]>([]);
  useEffect(() => {
    gemListPromise ??= engine.listGems();
    gemListPromise.then(setGems, () => (gemListPromise = null));
  }, []);
  return gems;
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI"];
const GEM_COLOR: Record<number, string> = { 1: "#e8735a", 2: "#7bd88f", 3: "#6fb6ff" };
const SOCKETS = 5;

function gemColor(g: { color?: number; str: number; dex: number; int: number }) {
  if (g.color && GEM_COLOR[g.color]) return GEM_COLOR[g.color];
  const m = Math.max(g.str, g.dex, g.int);
  if (!m) return "#c8c8c8";
  return m === g.str ? GEM_COLOR[1] : m === g.dex ? GEM_COLOR[2] : GEM_COLOR[3];
}

/** Skill icon from the game; for supports (which have no skill icon) the gem's own item art. */
function GemIcon({ art, icon, gemId, color, size, round }: { art: ArtSet | null | undefined; icon?: string; gemId?: string; color: string; size: number; round?: boolean }) {
  const { db } = useItemDatabase();
  const style = art ? spriteStyle(art, icon, size) : null;
  if (style) return <span aria-hidden className={`block flex-none ${round ? "rounded-full" : "rounded-sm"}`} style={style} />;
  const itemArt = gemId ? db?.gemArt?.[gemId] : undefined;
  if (itemArt) {
    return (
      <span aria-hidden className="flex flex-none items-center justify-center" style={{ width: size, height: size }}>
        <img src={iconUrl(itemArt)} alt="" className="max-h-full max-w-full object-contain" draggable={false} />
      </span>
    );
  }
  return (
    <span aria-hidden className="flex flex-none items-center justify-center" style={{ width: size, height: size }}>
      <span
        className="rotate-45 rounded-[3px] border"
        style={{
          width: size * 0.5,
          height: size * 0.5,
          borderColor: color,
          background: `radial-gradient(circle at 35% 35%, ${color}cc, ${color}33 60%, #0b0d12)`,
          boxShadow: `0 0 ${size * 0.25}px ${color}55`,
        }}
      />
    </span>
  );
}

/** Step 3: an in-game style skills screen. Your skills with their support sockets, every gem by tier, and a gem detail panel. */
export function SkillsScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const gems = useGemList();
  const art = useArt("gems");
  type Tab = GemClass | "Supports" | "All";
  const [tab, setTab] = useState<Tab>(() => {
    const c = useBuild.getState().snapshot?.className;
    return (GEM_CLASSES as readonly string[]).includes(c ?? "") ? (c as GemClass) : "All";
  });
  const treeArt = useArt("tree");
  const [query, setQuery] = useState("");
  const [colors, setColors] = useState<number[]>([]);
  /** 0 = the highest gem level your character level allows */
  const [level, setLevel] = useState(0);
  const [selected, setSelected] = useState<GemInfo | null>(null);
  const [group, setGroup] = useState<number | null>(null);

  const byName = useMemo(() => new Map(gems.map((g) => [g.name, g])), [gems]);
  const groupObj = snapshot?.skills.find((g) => g.index === group) ?? null;
  useEffect(() => {
    if (snapshot && group !== null && !snapshot.skills.some((g) => g.index === group)) setGroup(null);
  }, [snapshot, group]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = gems.filter((g) => {
      if ((tab === "Supports") !== g.support) return false;
      if (tab !== "Supports" && tab !== "All" && gemClass(g) !== tab) return false;
      if (colors.length && !colors.includes(g.color ?? 0)) return false;
      if (q && !`${g.name} ${g.tags} ${g.type} ${g.weapons ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const tiers = new Map<number, GemInfo[]>();
    for (const g of list) {
      const t = g.tier || 99;
      tiers.set(t, [...(tiers.get(t) ?? []), g]);
    }
    return [...tiers.entries()].sort((a, b) => a[0] - b[0]);
  }, [gems, tab, colors, query]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { All: 0, Supports: 0 };
    for (const g of gems) {
      if (g.support) c.Supports++;
      else (c.All++, (c[gemClass(g)] = (c[gemClass(g)] ?? 0) + 1));
    }
    return c;
  }, [gems]);
  const portrait = (name: string) => {
    const f = treeArt?.backgrounds[`Classes${name}`];
    return f ? `${treeArt!.base}${f}` : undefined;
  };
  const TABS: Tab[] = [...GEM_CLASSES, "General", "All", "Supports"];

  if (!snapshot) return null;
  const charLevel = snapshot.level;
  const used = new Set(snapshot.skills.flatMap((g) => g.gems.map((x) => x.name)));
  const supportsIn = (g: SkillGroupSummary) => g.gems.filter((x) => x.support);

  const addSkill = async (gem: GemInfo) => {
    if (await apply(() => engine.addSkill([{ name: gem.name, level: gemLevel(gem, level) }], snapshot.skills.length === 0))) {
      setGroup(useBuild.getState().snapshot?.skills.at(-1)?.index ?? null);
    }
  };
  const socket = (gem: GemInfo, into: number) => apply(() => engine.addGemToGroup(into, gem.id, gemLevel(gem, level)));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2">
      {/* Your skills ------------------------------------------------------------------------- */}
      <section className="panel w-[300px] flex-none">
        <div className="panel-head">Your skills</div>
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto p-2">
          {snapshot.skills.length === 0 && (
            <p className="rounded-md border border-dashed border-ink-600 p-4 text-center text-ink-400">
              Pick a skill gem in the overview and press <b className="text-ink-200">Add as new skill</b>.
            </p>
          )}
          {snapshot.skills.map((g) => {
            const main = g.gems.find((x) => !x.support) ?? g.gems[0];
            const on = group === g.index;
            const supports = supportsIn(g);
            return (
              <div
                key={g.index}
                onClick={() => setGroup(on ? null : g.index)}
                className={`cursor-pointer rounded-md border p-2 ${
                  on ? "border-gold-400 bg-[#1b1810] shadow-[inset_2px_0_0_var(--color-gold-400)]" : "border-ink-700 bg-[linear-gradient(#15171d,#0f1116)] hover:border-ink-500"
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="relative rounded border border-[#5a4b2c] bg-black p-0.5">
                    <GemIcon art={art} icon={main?.icon} gemId={main?.gemId} color={main ? gemColor(main) : "#888"} size={44} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-[15px] font-bold leading-tight text-[#e8d3a0]">{main?.name ?? g.label}</div>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap text-xs text-ink-400">
                      {main ? (
                        <label className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          Level
                          <select
                            value={main.level}
                            disabled={busy}
                            aria-label={`${main.name} gem level`}
                            onChange={(e) => apply(() => engine.setGemLevel(g.index, g.gems.indexOf(main) + 1, Number(e.target.value)))}
                            className={`field h-[20px] bg-[#161a23] px-0.5 text-xs ${main.levelReq > charLevel ? "border-danger text-danger" : ""}`}
                          >
                            {levelRange(main.minLevel, byName.get(main.name)?.maxLevel ?? 20).map((l) => (
                              <option key={l} value={l}>{l}</option>
                            ))}
                          </select>
                        </label>
                      ) : "Level ?"}
                      {main && main.levelReq > charLevel && <span className="font-semibold text-danger" title={`Gem level ${main.level} needs character level ${main.levelReq}`}>needs {main.levelReq}</span>}
                      {g.main && <span className="text-gold-400">★ Main</span>}
                    </div>
                  </div>
                  <button
                    className="text-ink-500 hover:text-danger"
                    title="Remove skill"
                    aria-label={`Remove ${main?.name ?? "skill"}`}
                    onClick={(e) => (e.stopPropagation(), apply(() => engine.removeSkillGroup(g.index)))}
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-1.5 pl-1">
                  {Array.from({ length: SOCKETS }, (_, i) => {
                    const sup = supports[i];
                    const gi = sup ? g.gems.indexOf(sup) + 1 : 0;
                    return sup ? (
                      <button
                        key={i}
                        title={`${sup.name}${sup.valid ? "" : " (not recognised)"} · click to remove`}
                        onClick={(e) => (e.stopPropagation(), apply(() => engine.removeGem(g.index, gi)))}
                        className={`relative flex size-8 items-center justify-center rounded-full border bg-black ${sup.valid ? "border-[#4a4234]" : "border-danger"} ${sup.enabled ? "" : "opacity-40"}`}
                      >
                        <GemIcon art={art} icon={sup.icon} gemId={sup.gemId} color={gemColor(sup)} size={26} round />
                      </button>
                    ) : (
                      <button
                        key={i}
                        disabled={!selected?.support || busy}
                        title={selected?.support ? `Socket ${selected.name}` : "Empty support socket. Pick a support gem to fill it."}
                        onClick={(e) => (e.stopPropagation(), selected?.support && socket(selected, g.index))}
                        className="flex size-8 items-center justify-center rounded-full border border-dashed border-ink-600 text-ink-500 enabled:hover:border-gold-400 enabled:hover:text-gold-300"
                      >
                        +
                      </button>
                    );
                  })}
                  {!g.main && (
                    <button
                      className="ml-auto text-[11px] text-ink-400 hover:text-gold-300"
                      onClick={(e) => (e.stopPropagation(), apply(() => engine.setMainSocketGroup(g.index)))}
                    >
                      Set main
                    </button>
                  )}
                </div>
                {supports.length > 0 && (
                  <div className="mt-1.5 truncate pl-1 text-[11px] text-ink-400">{supports.map((x) => x.name).join(" · ")}</div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Gem overview, like the game's ---------------------------------------------------------- */}
      <section className="panel min-w-0 flex-1">
        <div className="panel-head">
          {tab === "Supports" ? "Support gems overview" : tab === "All" ? "All skill gems" : `${tab} skills overview`}
          <span className="flex-1" />
          <span className="font-sans text-xs font-medium normal-case tracking-normal text-ink-400">{gems.length ? `${gems.length} gems from Path of Building` : ""}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-700 p-2">
          {[1, 2, 3].map((c) => (
            <button key={c} className="chip" aria-pressed={colors.includes(c)} onClick={() => setColors(colors.includes(c) ? colors.filter((x) => x !== c) : [...colors, c])}>
              <span className="size-2.5 rotate-45 rounded-[2px]" style={{ background: GEM_COLOR[c] }} />
              {c === 1 ? "Str" : c === 2 ? "Dex" : "Int"}
            </button>
          ))}
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search gems or tags, e.g. lightning" aria-label="Search gems" className="field h-[26px] min-w-0 flex-1" />
          <label className="flex items-center gap-1 text-xs text-ink-400">
            Gem level
            <select title="Gems can't go below their tier: a tier V skill starts at level 5" value={level} onChange={(e) => setLevel(Number(e.target.value))} className="field h-[26px] bg-[#161a23] px-1" aria-label="Gem level">
              <option value={0}>Best for my level</option>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
        </div>
        <div className="flex min-h-0 flex-1">
        <nav aria-label="Gem categories" className="flex w-[124px] flex-none flex-col gap-1 overflow-y-auto border-r border-[#2e2a20] bg-[#0c0b09] p-1.5">
          {TABS.map((t) => {
            const on = tab === t;
            const img = portrait(t);
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                aria-pressed={on}
                className={`flex items-center gap-2 rounded border px-1.5 py-1 text-left ${
                  on ? "border-gold-400 bg-[linear-gradient(90deg,#2a2416,#15120b)]" : "border-transparent hover:border-[#3a3326] hover:bg-[#16140f]"
                }`}
              >
                <span
                  className={`size-8 flex-none rounded-full border bg-cover bg-center ${on ? "border-gold-400" : "border-[#3a3326] grayscale-[.5]"} ${img ? "" : "flex items-center justify-center bg-[#1c1a14] text-xs text-[#8a7444]"}`}
                  style={img ? { backgroundImage: `url(${img})` } : undefined}
                >
                  {!img && (t === "Supports" ? "◆" : t === "All" ? "✦" : "◇")}
                </span>
                <span className="min-w-0">
                  <span className={`block truncate font-display text-[13px] font-bold leading-tight ${on ? "text-gold-300" : "text-[#d9cdb2]"}`}>{t}</span>
                  <span className="text-[10px] text-ink-400">{counts[t] ?? 0} gems</span>
                </span>
              </button>
            );
          })}
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0%,#191813,#0a0b0e_70%)] p-2">
          {rows.length === 0 && (
            <p className="p-6 text-center text-ink-400">
              {!gems.length
                ? "Loading gems…"
                : !query && colors.length === 0 && (counts[tab] ?? 0) === 0
                  ? `Path of Building doesn't have ${tab} skill gems yet. They'll show up here as soon as it adds them.`
                  : "No gems match."}
            </p>
          )}
          {rows.map(([tier, list]) => (
            <div key={tier} className="relative mb-2 flex rounded border border-[#2e2a20] bg-[linear-gradient(90deg,#16140f,#101014)]">
              <div className="flex w-10 flex-none items-start justify-center pt-2">
                <span className="rounded-sm border border-[#6b5a33] bg-[linear-gradient(#8a7444,#5a4a28)] px-1.5 font-display text-xs font-bold text-[#1a1408]">
                  {tier === 99 ? "—" : ROMAN[tier] ?? tier}
                </span>
              </div>
              <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-px">
                {list.map((g) => {
                  const on = selected?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      onClick={() => setSelected(g)}
                      onDoubleClick={() => (g.support ? group !== null && socket(g, group) : addSkill(g))}
                      className={`relative flex flex-col items-center gap-1 px-1 py-2 text-center ${on ? "bg-[#2a2416] outline outline-1 outline-gold-400" : "hover:bg-[#1c1a14]"}`}
                      title={g.name}
                    >
                      <span className={`rounded-sm border p-px ${on ? "border-gold-300" : "border-[#3a3326]"}`}>
                        <GemIcon art={art} icon={g.icon} gemId={g.id} color={gemColor(g)} size={48} />
                      </span>
                      <span className="line-clamp-2 font-display text-[12.5px] font-bold uppercase leading-[1.1] tracking-[.03em] text-[#d9cdb2]">{g.name}</span>
                      <span className={`text-[10px] ${reqFor(g, level) > charLevel ? "font-semibold text-danger" : "text-ink-400"}`}>
                        Level {gemLevel(g, level)}{reqFor(g, level) > charLevel ? ` · needs ${reqFor(g, level)}` : ""}
                      </span>
                      {used.has(g.name) && <span className="absolute left-1 top-1 size-2 rounded-full bg-gold-400" title="In your build" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        </div>
      </section>

      {/* Gem detail ----------------------------------------------------------------------- */}
      <GemDetail gem={selected} level={level} charLevel={charLevel} art={art} group={groupObj} onAdd={addSkill} onSocket={socket} busy={busy} byName={byName} />
    </div>
  );
}

function GemDetail({
  gem,
  level,
  charLevel,
  art,
  group,
  onAdd,
  onSocket,
  busy,
}: {
  gem: GemInfo | null;
  level: number;
  charLevel: number;
  art: ArtSet | null | undefined;
  group: SkillGroupSummary | null;
  onAdd: (g: GemInfo) => void;
  onSocket: (g: GemInfo, group: number) => void;
  busy: boolean;
  byName: Map<string, GemInfo>;
}) {
  const [tip, setTip] = useState<GemTooltip | null>(null);
  useEffect(() => {
    setTip(null);
    if (!gem) return;
    let live = true;
    engine.gemTooltip(gem.id, gemLevel(gem, level)).then((t) => live && setTip(t), () => {});
    return () => {
      live = false;
    };
  }, [gem, level]);

  if (!gem) {
    return (
      <section className="panel w-[360px] flex-none">
        <div className="panel-head">Gem</div>
        <p className="p-6 text-center text-ink-400">Click a gem to see what it does. Double-click to add it.</p>
      </section>
    );
  }
  const header = art && gem.art && art.backgrounds[gem.art] ? `${art.base}${art.backgrounds[gem.art]}` : undefined;
  const lines = trimTooltip(tip?.lines ?? []).filter((l) => (l.text ?? "").replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, "").trim() !== gem.tags);
  const fullGroup = group ? group.gems.filter((x) => x.support).length >= SOCKETS : false;
  const supportMain = group?.gems.find((x) => !x.support);

  return (
    <section className="panel w-[360px] flex-none overflow-hidden">
      <div className="relative h-[150px] flex-none overflow-hidden rounded-t-md border-b border-[#3a3326] bg-[#0b0a08]">
        {header && <img src={header} alt="" className="absolute inset-0 size-full object-cover opacity-80" />}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,8,8,.92)_25%,rgba(8,8,8,.2))]" />
        <div className="relative flex items-center gap-3 p-3">
          <span className="rounded border border-[#5a4b2c] bg-black p-0.5">
            <GemIcon art={art} icon={gem.icon} gemId={gem.id} color={gemColor(gem)} size={52} />
          </span>
          <div>
            <div className="font-display text-xl font-bold leading-tight text-[#74cabf]">{gem.name}</div>
            <div className="font-display text-sm font-semibold uppercase tracking-[.08em] text-[#6f9a98]">{gem.type}</div>
          </div>
        </div>
        <div className="relative px-3 font-display text-[13px] font-semibold uppercase tracking-[.04em] text-[#c9bfa6]">{gem.tags}</div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2 text-[12.5px] leading-snug">
        <div className="mb-1 flex flex-wrap gap-x-3 text-ink-300">
          {gem.tier > 0 && <span>Tier <b className="text-ink-200">{gem.tier}</b></span>}
          <span>Level <b className="text-ink-200">{gemLevel(gem, level)}</b></span>
          {gem.minLevel > 1 && <span>Min level <b className="text-ink-200">{gem.minLevel}</b></span>}
          {reqFor(gem, level) > 0 && (
            <span className={reqFor(gem, level) > charLevel ? "font-semibold text-danger" : ""}>
              Requires character level <b className={reqFor(gem, level) > charLevel ? "" : "text-ink-200"}>{reqFor(gem, level)}</b>
            </span>
          )}
        </div>
        {gem.weapons && <div className="mb-1 text-ink-300">Requires: <b className="text-ink-200">{gem.weapons}</b></div>}
        {!tip && <div className="text-ink-400">Loading…</div>}
        {lines.map((l, i) =>
          l.sep ? <div key={i} className="my-1 border-t border-[#2a261e]" /> : <PobLine key={i} text={l.text ?? ""} big={(l.size ?? 0) >= 20} />,
        )}
      </div>
      <div className="flex flex-none flex-col gap-1.5 border-t border-ink-700 p-2.5">
        {gem.support ? (
          group ? (
            <button className="btn btn-gold" disabled={busy || fullGroup} onClick={() => onSocket(gem, group.index)}>
              {fullGroup ? "All support sockets are full" : `Socket into ${supportMain?.name ?? group.label}`}
            </button>
          ) : (
            <p className="text-center text-xs text-ink-400">Select one of your skills on the left to socket this support.</p>
          )
        ) : (
          <button className="btn btn-gold" disabled={busy} onClick={() => onAdd(gem)}>Add as new skill (level {gemLevel(gem, level)})</button>
        )}
      </div>
    </section>
  );
}

/** A gem can't go below its tier (tier V skills start at gem level 5) or above its max level. */
function gemLevel(g: Pick<GemInfo, "minLevel" | "maxLevel" | "levelReqs">, level: number) {
  const min = g.minLevel ?? 1;
  if (level === 0) {
    // best for the character: the highest gem level whose requirement is met, never below the tier
    const cl = useBuild.getState().snapshot?.level ?? 1;
    let best = min;
    for (let l = min; l <= g.maxLevel; l++) if ((g.levelReqs?.[l - 1] ?? 0) <= cl) best = l;
    return best;
  }
  return Math.max(min, Math.min(level, g.maxLevel));
}
/** Character level a gem needs at the level it would be added at. */
function reqFor(g: GemInfo, level: number) {
  return g.levelReqs?.[gemLevel(g, level) - 1] ?? 0;
}
function levelRange(min: number, max: number) {
  return Array.from({ length: Math.max(1, max - min + 1) }, (_, i) => min + i);
}

/** Drop PoB's header lines we already show (name, type, tags, tier, level). */
function trimTooltip(lines: GemTooltip["lines"]) {
  const out = [...lines];
  const firstSep = out.findIndex((l) => l.sep);
  if (firstSep >= 0) out.splice(0, firstSep + 1);
  return out.filter((l) => {
    const t = (l.text ?? "").replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, "").trim();
    return l.sep || !(/^(Tier|Level):/.test(t) || /^\d+ Levels? from Gem/.test(t) || t === "");
  }).filter((l, i, arr) => !(l.sep && (i === 0 || arr[i - 1].sep)));
}

const POB_COLORS: Record<string, string> = {
  "0": "#000000", "1": "#ff4444", "2": "#44ff44", "3": "#8888ff", "4": "#ffff44",
  "5": "#ff44ff", "6": "#44ffff", "7": "#d0d0d0", "8": "#808080", "9": "#666666",
};

/** Render a PoB colour-coded string. */
function PobLine({ text, big }: { text: string; big?: boolean }) {
  const parts: { color?: string; text: string }[] = [];
  let color: string | undefined;
  for (const piece of text.split(/(\^x[0-9A-Fa-f]{6}|\^\d)/)) {
    if (/^\^x/.test(piece)) color = `#${piece.slice(2)}`;
    else if (/^\^\d$/.test(piece)) color = POB_COLORS[piece[1]];
    else if (piece) parts.push({ color, text: piece });
  }
  const centered = !/:\s/.test(text.replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, "")) || /Deals|Fires|increased|more|less/.test(text);
  return (
    <div className={`${centered ? "text-center" : ""} ${big ? "font-display text-[14px] font-bold uppercase tracking-[.05em]" : ""}`}>
      {parts.map((p, i) => <span key={i} style={{ color: p.color }}>{p.text.replace(/^\s+/, i === 0 ? "" : " ")}</span>)}
    </div>
  );
}

export type { GemSummary };
