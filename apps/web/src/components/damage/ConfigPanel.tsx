import { useEffect, useMemo, useState } from "react";
import type { ConfigOption, ConfigSection } from "@voe/engine/worker-client";
import { engine, useBuild } from "../../store";
import { PobText, stripPob } from "./PobText";

const ENEMY_PRESETS: { value: string; label: string }[] = [
  { value: "None", label: "Normal" },
  { value: "Boss", label: "Boss" },
  { value: "Pinnacle", label: "Pinnacle" },
  { value: "Uber", label: "Uber" },
];
const QUICK = new Set(["enemyIsBoss", "enemyLevel"]);

/** Path of Building's configuration: the enemy, your buffs and conditions. Only what matters for this build. */
export function ConfigPanel() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const [sections, setSections] = useState<ConfigSection[] | null>(null);
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>({ "Quest Rewards": true, General: true });

  useEffect(() => {
    let live = true;
    engine.configOptions().then((s) => live && setSections(s), () => live && setSections([]));
    return () => {
      live = false;
    };
  }, [snapshot]);

  const set = (o: ConfigOption, value: boolean | number | string | null) => apply(() => engine.setConfig(o.var, value));
  const byVar = useMemo(() => new Map((sections ?? []).flatMap((s) => s.options.map((o) => [o.var, o] as const))), [sections]);
  const boss = byVar.get("enemyIsBoss");
  const level = byVar.get("enemyLevel");
  const changed = (sections ?? []).flatMap((s) => s.options.filter((o) => o.changed));
  const q = query.trim().toLowerCase();

  return (
    <aside aria-label="Enemy and conditions" className="panel w-[340px] flex-none">
      <div className="panel-head">
        Enemy and conditions
        <span className="flex-1" />
        {changed.length > 0 && <span className="font-sans text-[11px] font-medium normal-case tracking-normal text-better">{changed.length} changed</span>}
      </div>
      <div className="flex flex-none flex-col gap-2.5 border-b border-ink-700 px-3 py-2.5">
        {boss && (
          <div>
            <div className="label-caps mb-1">Enemy</div>
            <div role="radiogroup" aria-label="Enemy type" className="grid grid-cols-4 gap-1">
              {ENEMY_PRESETS.map((p) => (
                <button
                  key={p.value}
                  role="radio"
                  aria-checked={boss.value === p.value}
                  className="chip justify-center"
                  aria-pressed={boss.value === p.value}
                  onClick={() => boss.value !== p.value && set(boss, p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {level && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="cfg-enemyLevel" className="text-ink-300">Enemy level</label>
            <CountInput id="cfg-enemyLevel" option={level} onCommit={(v) => set(level, v)} />
          </div>
        )}
        <input
          type="search"
          className="field"
          placeholder="Search settings (shocked, frenzy, armour…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search settings"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sections === null && <div className="px-3 py-3 text-ink-400">Loading settings…</div>}
        {sections?.map((s) => {
          const options = s.options.filter((o) => !QUICK.has(o.var) && (!q || stripPob(o.label).toLowerCase().includes(q) || o.var.toLowerCase().includes(q)));
          if (options.length === 0) return null;
          const isClosed = !q && closed[s.title];
          const nChanged = options.filter((o) => o.changed).length;
          return (
            <section key={s.title} className="border-b border-ink-750">
              <button
                className="flex w-full items-center gap-2 px-3 py-2 text-left font-display text-xs font-bold uppercase tracking-[.1em] text-[#c9b27a] hover:bg-ink-850"
                aria-expanded={!isClosed}
                onClick={() => setClosed((c) => ({ ...c, [s.title]: !isClosed }))}
              >
                <span aria-hidden className="w-2.5 text-ink-400">{isClosed ? "▸" : "▾"}</span>
                {s.title}
                <span className="flex-1" />
                {nChanged > 0 && <span className="font-sans text-[11px] normal-case tracking-normal text-better">{nChanged} set</span>}
                <span className="font-sans text-[11px] font-medium text-ink-500">{options.length}</span>
              </button>
              {!isClosed && (
                <div className="flex flex-col pb-1.5">
                  {options.map((o) => <OptionRow key={o.var} option={o} onSet={(v) => set(o, v)} />)}
                </div>
              )}
            </section>
          );
        })}
        <p className="px-3 py-2.5 text-[11px] leading-snug text-ink-400">
          These are Path of Building's own settings, showing only the ones that change something for this build. They are saved in your build code.
        </p>
      </div>
    </aside>
  );
}

function OptionRow({ option: o, onSet }: { option: ConfigOption; onSet: (v: boolean | number | string | null) => void }) {
  const label = o.label.replace(/[:?]\s*$/, o.label.trim().endsWith("?") ? "?" : "");
  const id = `cfg-${o.var.replace(/\W/g, "_")}`;
  return (
    <div className={`group flex min-h-[32px] items-center gap-2 px-3 py-0.5 ${o.changed ? "bg-better/5" : ""}`} title={o.tooltip ? stripPob(o.tooltip) : undefined}>
      {o.type === "check" ? (
        <label htmlFor={id} className="flex flex-1 cursor-pointer items-center gap-2 py-1">
          <input id={id} type="checkbox" className="size-4 flex-none accent-[var(--color-gold-400)]" checked={!!o.value} onChange={(e) => onSet(e.target.checked)} />
          <PobText text={label} className="leading-snug text-ink-300" />
        </label>
      ) : (
        <>
          <label htmlFor={id} className="flex-1 py-1 leading-snug text-ink-300"><PobText text={label} /></label>
          {o.type === "list" && o.list ? (
            <select id={id} className="field h-7 max-w-[150px] px-1.5 text-[12px]" value={String(o.value ?? o.default ?? "")} onChange={(e) => {
              const item = o.list!.find((i) => String(i.value) === e.target.value);
              if (item) onSet(item.value);
            }}>
              {o.list.map((i) => <option key={String(i.value)} value={String(i.value)}>{stripPob(i.label)}</option>)}
            </select>
          ) : (
            <CountInput id={id} option={o} onCommit={onSet} />
          )}
        </>
      )}
      <button
        className={`w-4 flex-none text-[12px] text-ink-400 hover:text-gold-300 ${o.changed ? "" : "invisible"}`}
        aria-label={`Reset ${stripPob(label)}`}
        title="Back to Path of Building's default"
        onClick={() => onSet(null)}
      >
        ↺
      </button>
    </div>
  );
}

function CountInput({ id, option: o, onCommit }: { id: string; option: ConfigOption; onCommit: (v: number | null) => void }) {
  const current = typeof o.value === "number" ? String(o.value) : "";
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  const commit = () => {
    if (text.trim() === "") return current !== "" && onCommit(null);
    const n = Number(text);
    if (!Number.isFinite(n)) return setText(current);
    if (String(n) !== current) onCommit(n);
  };
  return (
    <input
      id={id}
      type="number"
      className="field h-7 w-[76px] px-1.5 text-right text-[12px] tabular-nums"
      value={text}
      placeholder={o.placeholder !== undefined && o.placeholder !== null ? String(o.placeholder) : "–"}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
}
