import { useEffect, useMemo, useState } from "react";
import type { GemInfo, GemInput } from "@voe/engine/worker-client";
import { engine, useBuild } from "../store";
import { Empty } from "./ClassPicker";

/** "Fireball 20, Spell Echo" -> [{name: "Fireball", level: 20}, {name: "Spell Echo"}] */
export function parseGems(text: string): GemInput[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^(.*?)\s+(\d{1,2})$/);
      return m ? { name: m[1], level: Number(m[2]) } : { name: part };
    });
}

let gemListPromise: Promise<GemInfo[]> | null = null;
function useGemList() {
  const [gems, setGems] = useState<GemInfo[]>([]);
  useEffect(() => {
    gemListPromise ??= engine.listGems();
    gemListPromise.then(setGems, () => (gemListPromise = null));
  }, []);
  return gems;
}

/** Step 3: skill gems and their supports. */
export function SkillsScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const gems = useGemList();
  const [skill, setSkill] = useState("");
  const [level, setLevel] = useState("20");
  const [supports, setSupports] = useState<string[]>([]);
  const [support, setSupport] = useState("");
  const [query, setQuery] = useState("");

  const skillNames = useMemo(() => gems.filter((g) => !g.support).map((g) => g.name), [gems]);
  const supportNames = useMemo(() => gems.filter((g) => g.support).map((g) => g.name), [gems]);
  const browse = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gems.filter((g) => !q || g.name.toLowerCase().includes(q)).slice(0, 200);
  }, [gems, query]);
  if (!snapshot) return null;

  const gemShort = new Set(snapshot.warnings.filter((w) => w.sourceType === "gem" && w.source).map((w) => w.source!));

  const add = async () => {
    const lv = Number(level) || 20;
    const list: GemInput[] = [{ name: skill.trim(), level: lv }, ...supports.map((name) => ({ name, level: lv }))];
    if (await apply(() => engine.addSkill(list, true))) {
      setSkill("");
      setSupports([]);
    }
  };
  const addSupport = () => {
    const s = support.trim();
    if (s && !supports.includes(s)) setSupports([...supports, s]);
    setSupport("");
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2">
      <section className="panel flex-1">
        <div className="panel-head">Skills</div>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-3">
          <form
            className="flex flex-col gap-2 rounded-md border border-ink-700 bg-ink-850 p-3"
            onSubmit={(e) => (e.preventDefault(), skill.trim() && add())}
          >
            <div className="label-caps">Add a skill</div>
            <div className="flex flex-wrap gap-2">
              <input
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                list="voe-skill-gems"
                placeholder="Skill gem, e.g. Spark"
                aria-label="Skill gem"
                className="field min-w-0 flex-[2_1_200px]"
              />
              <label className="flex items-center gap-1.5 text-xs text-ink-400">
                Level
                <input value={level} onChange={(e) => setLevel(e.target.value)} type="number" min={1} max={40} aria-label="Gem level" className="field w-16" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {supports.map((s) => (
                <button key={s} type="button" className="chip" aria-pressed="true" onClick={() => setSupports(supports.filter((x) => x !== s))} title="Remove">
                  {s} ✕
                </button>
              ))}
              <input
                value={support}
                onChange={(e) => setSupport(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSupport())}
                list="voe-support-gems"
                placeholder="Add a support, then Enter"
                aria-label="Support gem"
                className="field h-[26px] min-w-0 flex-1"
              />
            </div>
            <datalist id="voe-skill-gems">{skillNames.map((n) => <option key={n} value={n} />)}</datalist>
            <datalist id="voe-support-gems">{supportNames.map((n) => <option key={n} value={n} />)}</datalist>
            <button className="btn btn-gold self-end" type="submit" disabled={busy || !skill.trim()}>Add skill</button>
          </form>

          {snapshot.skills.length === 0 ? (
            <Empty>No skills yet. Add your main skill to see its damage.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {snapshot.skills.map((group) => (
                <li key={group.index}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => apply(() => engine.setMainSocketGroup(group.index))}
                    aria-pressed={group.main}
                    className={`w-full rounded-md border px-3 py-2.5 text-left ${
                      group.main ? "border-gold-400 bg-[#1b1810] shadow-[inset_2px_0_0_var(--color-gold-400)]" : "border-ink-700 bg-ink-850 hover:border-ink-500"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`font-semibold ${group.main ? "text-gold-300" : ""}`}>{group.label}</span>
                      <span className="text-xs text-ink-400">{group.main ? "Main skill" : "Set as main"}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {group.gems.map((gem, i) => {
                        const bad = !gem.valid || gemShort.has(gem.name);
                        return (
                          <span
                            key={i}
                            className={`relative inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs ${
                              bad ? "border-danger bg-danger-bg text-danger-fg" : gem.support ? "border-ink-600 bg-ink-800 text-ink-300" : "border-[#2f4a6b] bg-[#0f1a26] text-[#bfe0ff]"
                            } ${gem.enabled ? "" : "line-through opacity-50"}`}
                            title={!gem.valid ? "Path of Building doesn't recognise this gem" : gemShort.has(gem.name) ? "Attribute requirement not met" : undefined}
                          >
                            <span className={`size-2 rounded-full ${gem.support ? "bg-ink-400" : "bg-int"}`} aria-hidden />
                            {gem.name} <span className="tabular-nums text-ink-400">{gem.level}</span>
                            {bad && <b className="text-danger">!</b>}
                          </span>
                        );
                      })}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="panel w-[300px] flex-none">
        <div className="panel-head">Gems · {gems.length}</div>
        <div className="border-b border-ink-700 p-2.5">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search gems" aria-label="Search gems" className="field w-full" />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto py-1">
          {browse.map((g) => (
            <li key={g.name}>
              <button
                className="flex w-full items-center gap-2 px-3 py-1 text-left hover:bg-ink-850"
                onClick={() => (g.support ? !supports.includes(g.name) && setSupports([...supports, g.name]) : setSkill(g.name))}
                title={g.support ? "Add as support" : "Use as skill"}
              >
                <span className={`size-2 rounded-full ${g.support ? "bg-ink-400" : "bg-int"}`} aria-hidden />
                <span className="flex-1 truncate">{g.name}</span>
                <span className="text-[11px] text-ink-400">{g.support ? "Support" : "Skill"}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
