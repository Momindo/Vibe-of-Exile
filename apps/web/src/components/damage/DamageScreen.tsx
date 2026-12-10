import { useEffect, useMemo, useState } from "react";
import type { DamageDetail, DamageTypePart, SkillDps, SkillOptionKey, Snapshot } from "@voe/engine/worker-client";
import { spriteStyle } from "../../data/art";
import { engine, useBuild } from "../../store";
import { useArt } from "../tree/PassiveTree";
import { ConfigPanel } from "./ConfigPanel";
import { BOSS_LABEL, TYPE_COLOR, compact, dec1, dec2, int, mult, pct } from "./format";
import { Breakdown } from "./PobText";

/** Damage step: the main skill as PoB calculates it, every skill's DPS, and the enemy you are hitting. */
export function DamageScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  const setStep = useBuild((s) => s.setStep);
  const d = snapshot?.damage ?? null;
  const activeSkills = snapshot?.skills.filter((g) => g.gems.some((x) => !x.support && x.valid)) ?? [];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2">
      <section aria-label="Damage" className="panel min-w-0 flex-1">
        <div className="panel-head">
          Damage
          <span className="flex-1" />
          <span className="font-sans text-[11px] font-medium normal-case tracking-normal text-ink-400">Every number is Path of Building's own calculation</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
          {!snapshot || activeSkills.length === 0 || !d ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center text-ink-400">
              <p className="max-w-sm">Add a skill to see how much damage it does, where the damage comes from and how the enemy reduces it.</p>
              <button className="btn btn-gold" onClick={() => setStep("skills")}>Go to skills</button>
            </div>
          ) : (
            <>
              <SkillHeader snapshot={snapshot} d={d} />
              <EnemyLine d={d} />
              <Numbers d={d} />
              <Composition d={d} />
              <Ailments d={d} />
              <SkillTable snapshot={snapshot} />
            </>
          )}
        </div>
      </section>
      <ConfigPanel />
    </div>
  );
}

function useApply() {
  return useBuild((s) => s.apply);
}

// ---------------------------------------------------------------------------------------------
function SkillIcon({ icon, size }: { icon?: string; size: number }) {
  const art = useArt("gems");
  const style = art ? spriteStyle(art, icon, size) : null;
  if (style) return <span aria-hidden className="block flex-none rounded-[3px] ring-1 ring-ink-600" style={style} />;
  return (
    <span aria-hidden className="flex flex-none items-center justify-center rounded-[3px] bg-ink-850 ring-1 ring-ink-600" style={{ width: size, height: size }}>
      <span className="rotate-45 rounded-[2px] border border-int bg-int/30" style={{ width: size * 0.42, height: size * 0.42 }} />
    </span>
  );
}

const FLAG_LABELS: [string, string][] = [
  ["attack", "Attack"], ["spell", "Spell"], ["melee", "Melee"], ["projectile", "Projectile"], ["area", "Area"],
  ["dot", "Damage over time"], ["minionDamage", "Minion"], ["totem", "Totem"], ["trap", "Trap"], ["mine", "Mine"],
  ["channelling", "Channelling"], ["triggered", "Triggered"], ["chaining", "Chains"],
];

function SkillHeader({ snapshot, d }: { snapshot: Snapshot; d: DamageDetail }) {
  const apply = useApply();
  const c = d.choices;
  const s = d.stats;
  const setOption = (key: SkillOptionKey, value: number | string) => apply(() => engine.setMainSkillOption(key, value));
  const total = s.CombinedDPS ?? s.TotalDPS ?? 0;
  const dot = (s.TotalDot ?? 0) + (s.IgniteDPS ?? 0) + (s.BleedDPS ?? 0) + (s.PoisonDPS ?? 0);
  const groups = snapshot.skills.filter((g) => g.gems.some((x) => !x.support && x.valid));
  const flags = FLAG_LABELS.filter(([k]) => d.flags[k]);

  return (
    <div className="flex gap-4 rounded-md border border-ink-700 bg-gradient-to-b from-ink-850 to-ink-900 p-3">
      <SkillIcon icon={c?.icon} size={64} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="main-skill">Main skill</label>
          <select
            id="main-skill"
            className="field h-9 max-w-[320px] font-display text-[17px] font-bold tracking-[.03em]"
            value={snapshot.skills.find((g) => g.main)?.index}
            onChange={(e) => {
              // read now: apply() awaits first, and React resets a controlled select in the meantime
              const index = Number(e.target.value);
              apply(() => engine.setMainSocketGroup(index));
            }}
          >
            {groups.map((g) => (
              <option key={g.index} value={g.index}>{g.label}</option>
            ))}
          </select>
          {c && c.skills.length > 1 && (
            <select aria-label="Skill in this group" className="field" value={c.skill} onChange={(e) => setOption("skill", Number(e.target.value))}>
              {c.skills.map((n, i) => <option key={i} value={i + 1}>{n}</option>)}
            </select>
          )}
          {c?.parts && (
            <select aria-label="Skill part" className="field" value={c.part} onChange={(e) => setOption("part", Number(e.target.value))}>
              {c.parts.map((n, i) => <option key={i} value={i + 1}>{n}</option>)}
            </select>
          )}
          {c?.minions && c.minions.length > 1 && (
            <select aria-label="Minion" className="field" value={c.minion} onChange={(e) => setOption("minion", e.target.value)}>
              {c.minions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          )}
          {c?.stages !== undefined && (
            <label className="flex items-center gap-1.5 text-ink-400">
              Stages
              <NumberInput value={c.stages} min={1} max={c.stagesMax} onCommit={(n) => setOption("stages", n)} />
            </label>
          )}
        </div>
        {c?.statSets && (
          <div role="group" aria-label="Which part of the skill to calculate" className="flex flex-wrap gap-1.5">
            {c.statSets.map((label, i) => (
              <button key={i} className="chip" aria-pressed={c.statSet === i + 1} onClick={() => setOption("statSet", i + 1)}>{label}</button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {d.minion && <span className="rounded bg-ink-800 px-2 py-0.5 text-[11px] text-ink-300">Damage from {d.minion}</span>}
          {flags.map(([k, label]) => (
            <span key={k} className="rounded bg-ink-800 px-2 py-0.5 text-[11px] uppercase tracking-[.06em] text-ink-400">{label}</span>
          ))}
        </div>
      </div>
      <div className="flex flex-none flex-col items-end justify-center gap-1 pl-2 text-right">
        <span className="label-caps">Total DPS</span>
        <span className="font-display text-[40px] font-bold leading-none tabular-nums text-gold-300" title={dec1(total)}>{compact(total)}</span>
        <span className="text-[12px] text-ink-400 tabular-nums">
          {compact(s.TotalDPS ?? 0)} hit{dot > 0 && <> · {compact(dot)} over time</>}
        </span>
        {(d.full.FullDPS ?? 0) > 0 && (
          <span className="text-[12px] text-ink-300 tabular-nums" title="Sum of every skill ticked in the table below, as in Path of Building">
            Full DPS <b className="text-ink-200">{compact(d.full.FullDPS)}</b>
          </span>
        )}
      </div>
    </div>
  );
}

function NumberInput({ value, min, max, onCommit }: { value: number; min?: number; max?: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    let n = Math.round(Number(text));
    if (!Number.isFinite(n)) return setText(String(value));
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    if (n !== value) onCommit(n);
    else setText(String(value));
  };
  return (
    <input
      type="number"
      className="field h-8 w-16 px-1.5 tabular-nums"
      value={text}
      min={min}
      max={max}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
}

// ---------------------------------------------------------------------------------------------
function EnemyLine({ d }: { d: DamageDetail }) {
  const e = d.enemy;
  const res = (["Fire", "Cold", "Lightning", "Chaos"] as const).filter((t) => d.types.some((x) => x.type === t) || (e.resist[t] ?? 0) !== 0);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-ink-700 bg-ink-875 px-3 py-2 text-[12.5px]">
      <span className="label-caps">Against</span>
      <b className="text-ink-200">{BOSS_LABEL[e.boss] ?? e.boss}</b>
      {e.level !== undefined && <span className="text-ink-400">level {e.level}</span>}
      {res.map((t) => (
        <span key={t} className="tabular-nums" style={{ color: TYPE_COLOR[t] }}>
          {t} res {int(e.resist[t])}%
        </span>
      ))}
      <span className="flex-1" />
      <span className="text-[11.5px] text-ink-400">Change the enemy and your buffs on the right. DPS here is after the enemy's resistances and armour, so it is lower than the in-game tooltip.</span>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
interface Tile {
  key: string;
  label: string;
  value: string;
  sub?: string;
  /** PoB breakdown keys to show when the tile is opened */
  breakdown: string[];
}

function breakdownsFor(d: DamageDetail): Record<string, string[]> {
  // Attacks keep most steps per weapon; merge the main hand's in under the shared keys.
  return { ...(d.hands[0]?.breakdowns ?? {}), ...d.breakdowns };
}

function Numbers({ d }: { d: DamageDetail }) {
  // attacks (and minion attacks) keep some numbers per weapon only
  const s = { ...(d.hands[0]?.stats ?? {}), ...d.stats };
  const [open, setOpen] = useState<string | null>(null);
  const bds = breakdownsFor(d);
  const isAttack = !!d.flags.attack || d.hands.length > 0;
  const tiles: Tile[] = [
    { key: "avg", label: "Average hit", value: compact(s.AverageHit), sub: s.TotalMin !== undefined ? `${int(s.TotalMin)} – ${int(s.TotalMax)} non-crit` : undefined, breakdown: ["AverageHit", "AverageDamage"] },
    { key: "speed", label: isAttack ? "Attacks per second" : d.flags.spell ? "Casts per second" : "Uses per second", value: dec2(s.Speed), sub: s.Time ? `${dec2(s.Time)} s each` : undefined, breakdown: ["Speed", "Time"] },
    { key: "crit", label: "Crit chance", value: pct(s.CritChance), sub: s.PreEffectiveCritChance !== undefined && Math.abs((s.PreEffectiveCritChance ?? 0) - (s.CritChance ?? 0)) > 0.05 ? `${pct(s.PreEffectiveCritChance)} before hit roll` : undefined, breakdown: ["CritChance", "PreEffectiveCritChance"] },
    { key: "critx", label: "Crit multiplier", value: mult(s.CritMultiplier), sub: s.CritEffect ? `crits add ${dec1(((s.CritEffect ?? 1) - 1) * 100)}% overall` : undefined, breakdown: ["CritEffect"] },
  ];
  if (isAttack || (s.HitChance ?? 100) < 100) {
    tiles.push({ key: "hit", label: "Chance to hit", value: pct(s.HitChance), sub: s.Accuracy ? `${int(s.Accuracy)} accuracy` : undefined, breakdown: ["AccuracyHitChance", "Accuracy"] });
  }
  const cost = (s.ManaCost ?? 0) > 0 ? { v: s.ManaCost, ps: s.ManaPerSecondCost, what: "mana" } : (s.LifeCost ?? 0) > 0 ? { v: s.LifeCost, ps: s.LifePerSecondCost, what: "life" } : null;
  if (cost) tiles.push({ key: "cost", label: "Cost", value: `${int(cost.v)} ${cost.what}`, sub: cost.ps ? `${dec1(cost.ps)} ${cost.what} per second` : undefined, breakdown: ["ManaCost", "ManaPerSecondCost"] });
  tiles.push({ key: "dps", label: "Hit DPS", value: compact(s.TotalDPS), sub: "average hit × speed", breakdown: ["TotalDPS"] });

  const openTile = tiles.find((t) => t.key === open);
  const openLines = openTile?.breakdown.filter((k) => bds[k]?.length) ?? [];

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-2">
        {tiles.map((t) => {
          const has = t.breakdown.some((k) => bds[k]?.length);
          const on = open === t.key;
          return (
            <button
              key={t.key}
              disabled={!has}
              aria-expanded={has ? on : undefined}
              onClick={() => setOpen(on ? null : t.key)}
              className={`flex flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left transition-colors ${
                on ? "border-gold-400 bg-gold-900/40" : "border-ink-700 bg-ink-850 enabled:hover:border-ink-500"
              }`}
            >
              <span className="label-caps flex w-full items-center justify-between">
                {t.label}
                {has && <span aria-hidden className={`text-[10px] ${on ? "text-gold-300" : "text-ink-500"}`}>{on ? "▾" : "▸"}</span>}
              </span>
              <span className="font-display text-[22px] font-bold leading-tight tabular-nums">{t.value}</span>
              {t.sub && <span className="text-[11px] text-ink-400 tabular-nums">{t.sub}</span>}
            </button>
          );
        })}
      </div>
      {openTile && openLines.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {openLines.map((k) => (
            <div key={k}>
              <div className="label-caps mb-1">How Path of Building gets this: {k}</div>
              <Breakdown lines={bds[k]!} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
function Composition({ d }: { d: DamageDetail }) {
  const types: DamageTypePart[] = d.types.length ? d.types : (d.hands[0]?.types ?? []);
  const bds = breakdownsFor(d);
  const [open, setOpen] = useState<string | null>(null);
  if (types.length === 0) return null;
  return (
    <div className="rounded-md border border-ink-700 bg-ink-850">
      <div className="flex items-center justify-between border-b border-ink-700 px-3 py-1.5">
        <h2 className="font-display text-xs font-bold uppercase tracking-[.12em] text-[#c9b27a]">Damage per hit</h2>
        <span className="text-[11px] text-ink-400">click a row for Path of Building's steps</span>
      </div>
      <div className="flex h-3 overflow-hidden border-b border-ink-750" aria-hidden>
        {types.map((t) => <span key={t.type} style={{ width: `${t.share * 100}%`, background: TYPE_COLOR[t.type] }} />)}
      </div>
      <table className="w-full text-[12.5px] tabular-nums">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-[.06em] text-ink-400">
            <th className="px-3 py-1.5 font-semibold">Type</th>
            <th className="px-2 py-1.5 font-semibold" title="Before enemy resistances and armour, as the in-game tooltip shows">Tooltip range</th>
            <th className="px-2 py-1.5 font-semibold" title="What the enemy actually takes">Lands for</th>
            <th className="px-2 py-1.5 text-right font-semibold">Avg hit</th>
            <th className="px-2 py-1.5 text-right font-semibold">Avg crit</th>
            <th className="px-2 py-1.5 text-right font-semibold" title="How much of the damage the enemy lets through">Enemy takes</th>
            <th className="px-3 py-1.5 text-right font-semibold">Share</th>
          </tr>
        </thead>
        <tbody>
          {types.map((t) => {
            const eff = t.effMult ?? 1;
            const raw = (v: number) => (eff > 0 ? v / eff : v);
            const on = open === t.type;
            const lines = bds[t.type];
            return (
              <FragmentRow key={t.type} on={on} lines={lines}>
                <tr
                  className={`border-t border-ink-750 ${lines ? "cursor-pointer hover:bg-ink-800" : ""} ${on ? "bg-ink-800" : ""}`}
                  onClick={() => lines && setOpen(on ? null : t.type)}
                  aria-expanded={lines ? on : undefined}
                >
                  <td className="px-3 py-1.5">
                    <span className="flex items-center gap-2 font-semibold" style={{ color: TYPE_COLOR[t.type] }}>
                      <span className="size-2.5 rounded-sm" style={{ background: TYPE_COLOR[t.type] }} />
                      {t.type}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-ink-400">{int(raw(t.min))} – {int(raw(t.max))}</td>
                  <td className="px-2 py-1.5">{int(t.min)} – {int(t.max)}</td>
                  <td className="px-2 py-1.5 text-right">{dec1(t.average)}</td>
                  <td className="px-2 py-1.5 text-right">{t.crit !== undefined ? dec1(t.crit) : "–"}</td>
                  <td className={`px-2 py-1.5 text-right ${eff < 0.999 ? "text-worse" : eff > 1.001 ? "text-better" : "text-ink-300"}`}>{pct(eff * 100)}</td>
                  <td className="px-3 py-1.5 text-right font-semibold">{pct(t.share * 100)}</td>
                </tr>
              </FragmentRow>
            );
          })}
        </tbody>
      </table>
      {d.hands.length > 1 && (
        <div className="grid grid-cols-2 gap-2 border-t border-ink-700 p-2 text-[12px]">
          {d.hands.map((h) => (
            <div key={h.key} className="rounded border border-ink-750 px-2.5 py-1.5">
              <div className="label-caps mb-0.5">{h.label}</div>
              <div className="tabular-nums text-ink-300">
                {compact(h.stats.TotalDPS)} DPS · {compact(h.stats.AverageHit)} avg hit · {dec2(h.stats.Speed)}/s · {pct(h.stats.CritChance)} crit · {pct(h.stats.HitChance)} hit
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FragmentRow({ on, lines, children }: { on: boolean; lines?: string[]; children: React.ReactNode }) {
  return (
    <>
      {children}
      {on && lines && (
        <tr>
          <td colSpan={7} className="px-3 pb-2.5 pt-1">
            <Breakdown lines={lines} />
          </td>
        </tr>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
interface AilmentCard {
  key: string;
  label: string;
  color: string;
  dps?: number;
  chance?: number;
  duration?: number;
  buildup?: number;
  breakdown?: string;
}

function Ailments({ d }: { d: DamageDetail }) {
  const s = d.stats;
  const [open, setOpen] = useState<string | null>(null);
  const bds = breakdownsFor(d);
  const cards: AilmentCard[] = [
    { key: "dot", label: "Skill damage over time", color: "var(--color-chaos)", dps: s.TotalDot, breakdown: "TotalDot" },
    { key: "ignite", label: "Ignite", color: "var(--color-fire)", dps: s.IgniteDPS, chance: s.IgniteChance, duration: s.IgniteDuration, breakdown: "IgniteDPS" },
    { key: "bleed", label: "Bleeding", color: "#e05252", dps: s.BleedDPS, chance: s.BleedChance, duration: s.BleedDuration, breakdown: "BleedDPS" },
    { key: "poison", label: "Poison", color: "#8fd46a", dps: s.PoisonDPS, chance: s.PoisonChance, duration: s.PoisonDuration, breakdown: "PoisonDPS" },
    { key: "impale", label: "Impale", color: "#d8cfbf", dps: s.ImpaleDPS, chance: s.ImpaleChance },
    { key: "shock", label: "Shock", color: "var(--color-lightning)", chance: s.ShockChanceOnHit },
    { key: "freeze", label: "Freeze", color: "var(--color-cold)", buildup: s.FreezeBuildupAvg },
    { key: "electrocute", label: "Electrocute", color: "var(--color-lightning)", buildup: s.ElectrocuteBuildupAvg },
    { key: "stun", label: "Heavy stun", color: "#c9b27a", buildup: s.HeavyStunBuildupAvg },
  ].filter((c) => (c.dps ?? 0) >= 1 || (c.chance ?? 0) >= 1 || (c.buildup ?? 0) >= 1);
  if (cards.length === 0) return null;
  const openCard = cards.find((c) => c.key === open);
  return (
    <div className="rounded-md border border-ink-700 bg-ink-850">
      <h2 className="border-b border-ink-700 px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[.12em] text-[#c9b27a]">Damage over time and ailments</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2 p-2">
        {cards.map((c) => {
          const has = !!(c.breakdown && bds[c.breakdown]?.length);
          return (
            <button
              key={c.key}
              disabled={!has}
              onClick={() => setOpen(open === c.key ? null : c.key)}
              aria-expanded={has ? open === c.key : undefined}
              className={`rounded border px-2.5 py-1.5 text-left ${open === c.key ? "border-gold-400" : "border-ink-750"} enabled:hover:border-ink-500`}
            >
              <div className="font-semibold" style={{ color: c.color }}>{c.label}</div>
              {(c.dps ?? 0) > 0.05 && <div className="font-display text-[18px] font-bold tabular-nums">{compact(c.dps)} <span className="text-[11px] font-medium text-ink-400">DPS</span></div>}
              <div className="text-[11.5px] text-ink-400 tabular-nums">
                {c.chance !== undefined && <span>{pct(c.chance)} chance </span>}
                {c.duration !== undefined && (c.dps ?? 0) > 0 && <span>· {dec1(c.duration)} s</span>}
                {c.buildup !== undefined && <span>{pct(c.buildup)} of threshold per hit</span>}
              </div>
            </button>
          );
        })}
      </div>
      {openCard?.breakdown && bds[openCard.breakdown] && (
        <div className="px-2 pb-2">
          <Breakdown lines={bds[openCard.breakdown]!} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
/** Every skill's DPS on its own, PoB's Full DPS ticks, and a click to make one the main skill. */
function SkillTable({ snapshot }: { snapshot: Snapshot }) {
  const apply = useApply();
  const [rows, setRows] = useState<SkillDps[] | null>(null);
  useEffect(() => {
    let live = true;
    engine.skillDps().then((r) => live && setRows(r), () => live && setRows([]));
    return () => {
      live = false;
    };
  }, [snapshot]);
  const max = useMemo(() => Math.max(1, ...(rows ?? []).map((r) => r.total)), [rows]);
  const groups = new Map(snapshot.skills.map((g) => [g.index, g]));
  const full = snapshot.damage?.full.FullDPS ?? 0;
  const anyIncluded = snapshot.skills.some((g) => g.includeInFullDPS);

  return (
    <div className="rounded-md border border-ink-700 bg-ink-850">
      <div className="flex items-center justify-between border-b border-ink-700 px-3 py-1.5">
        <h2 className="font-display text-xs font-bold uppercase tracking-[.12em] text-[#c9b27a]">All skills</h2>
        <span className="text-[11.5px] text-ink-400">
          {anyIncluded ? <>Full DPS of ticked skills: <b className="text-ink-200 tabular-nums">{compact(full)}</b></> : "Tick skills you use together to get Full DPS"}
        </span>
      </div>
      {rows === null ? (
        <div className="px-3 py-3 text-ink-400">Calculating…</div>
      ) : rows.length === 0 ? (
        <div className="px-3 py-3 text-ink-400">No damaging skills yet.</div>
      ) : (
        <ul>
          {[...rows].sort((a, b) => b.total - a.total).map((r) => {
            const g = groups.get(r.index);
            const main = g?.main;
            return (
              <li key={r.index} className={`flex items-center gap-3 border-t border-ink-750 px-3 py-1.5 first:border-0 ${main ? "bg-gold-900/30" : ""}`}>
                <input
                  type="checkbox"
                  aria-label={`Count ${r.label} in Full DPS`}
                  title="Count in Full DPS"
                  className="size-4 accent-[var(--color-gold-400)]"
                  checked={g?.includeInFullDPS ?? false}
                  onChange={(e) => {
                    const on = e.target.checked;
                    apply(() => engine.setIncludeInFullDPS(r.index, on));
                  }}
                />
                <SkillIcon icon={r.icon} size={28} />
                <button
                  className={`w-[180px] truncate text-left font-semibold ${main ? "text-gold-300" : "hover:text-gold-300"}`}
                  onClick={() => !main && apply(() => engine.setMainSocketGroup(r.index))}
                  title={main ? "Main skill" : "Make this the main skill"}
                >
                  {r.label}
                </button>
                <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-ink-750" aria-hidden>
                  <div className="absolute inset-y-0 left-0 rounded-full bg-gold-500" style={{ width: `${((r.total - r.dot) / max) * 100}%` }} />
                  <div className="absolute inset-y-0 rounded-full bg-chaos" style={{ left: `${((r.total - r.dot) / max) * 100}%`, width: `${(r.dot / max) * 100}%` }} />
                </div>
                <span className="w-[70px] text-right font-display text-[16px] font-bold tabular-nums" title={r.parts.map((p) => `${p.name}: ${dec1(p.dps)}${p.count > 1 ? ` × ${p.count}` : ""}`).join("\n")}>
                  {compact(r.total)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
