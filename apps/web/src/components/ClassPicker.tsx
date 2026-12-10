import { useEffect, useState } from "react";
import type { ClassInfo } from "@voe/engine/worker-client";
import { engine, useBuild } from "../store";
import { PassiveTree, useArt, useTreeLayout } from "./tree/PassiveTree";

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
  const art = useArt("tree");
  const portrait = (key: string) => (art?.backgrounds[key] ? `${art.base}${art.backgrounds[key]}` : undefined);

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
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0%,#191813,#0a0b0e_70%)] p-3">
        {classes.length === 0 && <p className="text-ink-400">Loading classes…</p>}
        {classes.map((c) => {
          const on = c.id === snapshot?.classId;
          const img = portrait(`Classes${c.name}`);
          return (
            <button
              key={c.id}
              disabled={busy}
              onClick={() => pick(c)}
              aria-pressed={on}
              className={`group flex flex-col overflow-hidden rounded-md border text-left transition ${
                on ? "border-gold-400 shadow-[0_0_24px_rgba(214,168,74,.25)]" : "border-[#3a3326] hover:border-gold-400"
              } bg-[#0c0b09]`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#15130e]">
                {img && (
                  <img
                    src={img}
                    alt=""
                    className={`absolute inset-0 size-full scale-[1.35] object-cover object-[50%_40%] transition duration-300 ${on ? "" : "brightness-[.8] saturate-[.85] group-hover:brightness-100 group-hover:saturate-100"}`}
                    draggable={false}
                  />
                )}
                <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgba(8,7,5,.95))]" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between px-3 pb-2">
                  <span className={`font-display text-2xl font-bold tracking-[.06em] drop-shadow ${on ? "text-gold-300" : "text-[#eadfc4]"}`}>{c.name}</span>
                  {on && <span className="mb-1 text-xs font-semibold text-gold-400">Selected</span>}
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-3">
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
                <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                  {c.ascendancies.map((a) => {
                    const ai = portrait(`Classes${a.name}`);
                    return (
                      <span key={a.id} className="flex items-center gap-1.5 text-xs text-ink-300">
                        <span className="size-6 flex-none rounded-full border border-[#3a3326] bg-[#1c1a14] bg-cover bg-center" style={ai ? { backgroundImage: `url(${ai})` } : undefined} />
                        {a.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Step 5: pick an ascendancy (portraits like the game), then allocate its tree. */
export function AscendancyPicker() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const setStep = useBuild((s) => s.setStep);
  const cls = useClasses().find((c) => c.id === snapshot?.classId);
  const art = useArt("tree");
  const layout = useTreeLayout();
  const layoutClass = layout?.classes.find((c) => c.id === snapshot?.classId);
  const chosen = snapshot && snapshot.ascendClassId > 0;

  const portrait = (name: string) => {
    const key = layoutClass?.ascendancies.find((a) => a.name === name)?.background?.image;
    const file = key && art?.backgrounds[key];
    return file ? `${art!.base}${file}` : undefined;
  };

  return (
    <section className="panel flex-1 overflow-hidden">
      <div className="panel-head">Ascendancy{cls ? ` · ${cls.name}` : ""}</div>
      {!cls ? (
        <div className="p-3">
          <Empty>
            Pick a class first.{" "}
            <button className="text-gold-400 hover:underline" onClick={() => setStep("class")}>Go to Class</button>
          </Empty>
        </div>
      ) : (
        <>
          <div className="flex flex-none gap-2 overflow-x-auto border-b border-ink-700 bg-ink-875 p-2">
            {cls.ascendancies.map((a) => {
              const on = a.id === snapshot?.ascendClassId;
              const img = portrait(a.name);
              return (
                <button
                  key={a.id}
                  disabled={busy}
                  aria-pressed={on}
                  onClick={() => apply(() => engine.selectAscendancy(on ? 0 : a.id))}
                  title={on ? "Click to clear" : `Choose ${a.name}`}
                  className={`flex items-center gap-2.5 rounded-md border py-1.5 pl-1.5 pr-4 text-left ${
                    on ? "border-gold-400 bg-[#1b1810]" : "border-ink-700 bg-ink-850 hover:border-gold-400"
                  }`}
                >
                  <span
                    className={`size-11 flex-none rounded-full border-2 bg-cover bg-center ${on ? "border-gold-400" : "border-ink-600 grayscale-[.6]"}`}
                    style={img ? { backgroundImage: `url(${img})` } : undefined}
                  />
                  <span>
                    <span className={`block font-display text-base font-bold leading-tight ${on ? "text-gold-300" : ""}`}>{a.name}</span>
                    <span className="text-xs text-ink-400">{on ? "Selected" : "Choose"}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {chosen ? (
            <PassiveTree mode="ascendancy" />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="grid max-w-3xl grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
                {cls.ascendancies.map((a) => {
                  const img = portrait(a.name);
                  return (
                    <button
                      key={a.id}
                      disabled={busy}
                      onClick={() => apply(() => engine.selectAscendancy(a.id))}
                      className="group flex flex-col items-center gap-2"
                    >
                      <span
                        className="size-44 rounded-full border-2 border-ink-600 bg-ink-850 bg-cover bg-center shadow-[0_0_40px_rgba(0,0,0,.6)] transition group-hover:border-gold-400 group-hover:shadow-[0_0_30px_rgba(214,168,74,.35)]"
                        style={img ? { backgroundImage: `url(${img})` } : undefined}
                      />
                      <span className="font-display text-lg font-bold group-hover:text-gold-300">{a.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border border-dashed border-ink-600 p-4 text-center text-ink-400">{children}</div>;
}
