import { useEffect, useState } from "react";
import type { GemInfo, GemInput } from "@voe/engine/worker-client";
import { engine, useBuild } from "../store";
import { Button, Panel } from "./Panel";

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
    gemListPromise.then(setGems, () => {});
  }, []);
  return gems;
}

export function SkillsPanel() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const gems = useGemList();
  if (!snapshot) return null;

  const add = async () => {
    if (await apply(() => engine.addSkill(parseGems(text), true))) {
      setText("");
      setAdding(false);
    }
  };

  return (
    <Panel title="Skills" action={<Button onClick={() => setAdding((a) => !a)}>{adding ? "Cancel" : "Add skill"}</Button>}>
      {adding && (
        <form className="mb-4 flex gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            list="gem-names"
            placeholder="Skill and supports, e.g. Fireball 20, Spell Echo 20"
            aria-label="Skill gems"
            className="flex-1 rounded-md border border-ink-600 bg-ink-950 px-3 py-1.5 text-sm placeholder:text-ink-400 focus:border-gold-500 focus:outline-none"
          />
          <datalist id="gem-names">
            {gems.map((g) => (
              <option key={g.name} value={g.name}>{g.support ? "Support" : "Skill"}</option>
            ))}
          </datalist>
          <Button variant="primary" type="submit" disabled={busy || !text.trim()}>Add</Button>
        </form>
      )}
      {snapshot.skills.length === 0 ? (
        <p className="text-sm text-ink-400">No skills yet. Add one to see its damage.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {snapshot.skills.map((group) => (
            <li key={group.index}>
              <button
                type="button"
                disabled={busy}
                onClick={() => apply(() => engine.setMainSocketGroup(group.index))}
                aria-pressed={group.main}
                className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                  group.main ? "border-gold-500 bg-ink-800" : "border-ink-700 hover:border-ink-600"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-sm font-medium ${group.main ? "text-gold-400" : "text-ink-200"}`}>{group.label}</span>
                  {group.main && <span className="text-xs text-gold-500">Main skill</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {group.gems.map((gem, i) => (
                    <span
                      key={i}
                      className={`rounded px-1.5 py-0.5 text-xs ${gem.support ? "bg-ink-700 text-ink-400" : "bg-ink-700 text-ink-200"} ${gem.enabled ? "" : "line-through opacity-50"} ${gem.valid ? "" : "ring-1 ring-red-400/60"}`}
                      title={gem.valid ? undefined : "Path of Building doesn't recognise this gem"}
                    >
                      {gem.name} <span className="text-ink-400">{gem.level}</span>
                    </span>
                  ))}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
