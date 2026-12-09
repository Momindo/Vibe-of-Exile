import { useEffect, useState } from "react";
import type { ClassInfo } from "@voe/engine/worker-client";
import { engine, useBuild } from "../store";

let classesPromise: Promise<ClassInfo[]> | null = null;
export function useClasses() {
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  useEffect(() => {
    classesPromise ??= engine.listClasses();
    classesPromise.then(setClasses, () => (classesPromise = null));
  }, []);
  return classes;
}

const ATTR_STYLE = [
  ["str", "STR", "var(--color-str)"],
  ["dex", "DEX", "var(--color-dex)"],
  ["int", "INT", "var(--color-int)"],
] as const;

/** Step 1: pick a class. The class decides where you start on the tree and your base attributes. */
export function ClassPicker() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const setStep = useBuild((s) => s.setStep);
  const classes = useClasses().filter((c) => c.name);
  const max = Math.max(1, ...classes.flatMap((c) => [c.str, c.dex, c.int]));

  const pick = async (c: ClassInfo) => {
    if (c.id === snapshot?.classId) return setStep("items");
    if (await apply(() => engine.selectClass(c.id))) setStep("items");
  };

  return (
    <section className="panel flex-1">
      <div className="panel-head">
        Choose your class
        <span className="flex-1" />
        <span className="font-sans text-xs font-medium normal-case tracking-normal text-ink-400">
          You pick an ascendancy later, after the passive tree.
        </span>
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5 overflow-y-auto p-3">
        {classes.length === 0 && <p className="text-ink-400">Loading classes…</p>}
        {classes.map((c) => {
          const on = c.id === snapshot?.classId;
          return (
            <button
              key={c.id}
              disabled={busy}
              onClick={() => pick(c)}
              aria-pressed={on}
              className={`group flex flex-col gap-3 rounded-md border p-3.5 text-left transition-colors ${
                on ? "border-gold-400 bg-[#1b1810] shadow-[inset_2px_0_0_var(--color-gold-400)]" : "border-ink-700 bg-ink-850 hover:border-gold-400"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className={`font-display text-xl font-bold tracking-[.04em] ${on ? "text-gold-300" : "text-ink-200"}`}>{c.name}</span>
                {on && <span className="text-xs font-semibold text-gold-400">Selected</span>}
              </div>
              <div className="flex flex-col gap-1.5">
                {ATTR_STYLE.map(([k, label, color]) => (
                  <div key={k} className="flex items-center gap-2">
                    <span className="w-8 font-display text-xs font-bold tracking-[.08em]" style={{ color }}>{label}</span>
                    <div className="h-[5px] flex-1 rounded-full bg-[#232833]">
                      <div className="h-[5px] rounded-full" style={{ width: `${(c[k] / max) * 100}%`, background: color }} />
                    </div>
                    <span className="w-6 text-right text-xs tabular-nums text-ink-300">{c[k]}</span>
                  </div>
                ))}
              </div>
              <div className="text-xs text-ink-400">
                Ascendancies: {c.ascendancies.map((a) => a.name).join(", ") || "none yet"}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Step 5: pick an ascendancy for the chosen class. */
export function AscendancyPicker() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const setStep = useBuild((s) => s.setStep);
  const cls = useClasses().find((c) => c.id === snapshot?.classId);

  return (
    <section className="panel flex-1">
      <div className="panel-head">Ascendancy{cls ? ` · ${cls.name}` : ""}</div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
        {!cls || snapshot?.classId === 0 ? (
          <Empty>
            Pick a class first.{" "}
            <button className="text-gold-400 hover:underline" onClick={() => setStep("class")}>Go to Class</button>
          </Empty>
        ) : (
          <div className="grid auto-rows-min grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5">
            {[{ id: 0, name: "None" }, ...cls.ascendancies].map((a) => {
              const on = a.id === snapshot?.ascendClassId;
              return (
                <button
                  key={a.id}
                  disabled={busy}
                  aria-pressed={on}
                  onClick={() => !on && apply(() => engine.selectAscendancy(a.id))}
                  className={`rounded-md border p-4 text-left ${
                    on ? "border-gold-400 bg-[#1b1810] shadow-[inset_2px_0_0_var(--color-gold-400)]" : "border-ink-700 bg-ink-850 hover:border-gold-400"
                  }`}
                >
                  <div className={`font-display text-lg font-bold ${on ? "text-gold-300" : ""}`}>{a.name}</div>
                  <div className="text-xs text-ink-400">{a.id === 0 ? "No ascendancy" : on ? "Selected" : "Select"}</div>
                </button>
              );
            })}
          </div>
        )}
        <Empty>The ascendancy tree, with its notables to allocate, is next on the roadmap.</Empty>
      </div>
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border border-dashed border-ink-600 p-4 text-center text-ink-400">{children}</div>;
}
