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

/** Step 1: pick a class. The class decides where you start on the tree and your base attributes. */
export function ClassPicker() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const setStep = useBuild((s) => s.setStep);
  const classes = useClasses().filter((c) => c.name);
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
      <div className="flex min-h-0 flex-1 flex-wrap content-center items-start justify-center gap-x-10 gap-y-8 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_30%,#1c1912,#0a0b0e_70%)] p-6">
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
              className="group flex w-[190px] flex-col items-center gap-2.5 text-center"
            >
              <span
                className={`relative block size-[164px] overflow-hidden rounded-full border-[3px] transition ${
                  on
                    ? "border-gold-300 shadow-[0_0_0_2px_#3a2c10,0_0_32px_rgba(240,203,122,.45)]"
                    : "border-[#6b5628] shadow-[0_0_0_2px_#1a150b,0_8px_24px_rgba(0,0,0,.6)] group-hover:border-gold-400 group-hover:shadow-[0_0_0_2px_#2a2110,0_0_24px_rgba(214,168,74,.3)]"
                } bg-[#15130e]`}
              >
                {img && (
                  <img
                    src={img}
                    alt=""
                    className={`absolute inset-0 size-full scale-[1.5] object-cover object-[50%_38%] transition duration-300 ${on ? "" : "brightness-[.75] saturate-[.8] group-hover:brightness-100 group-hover:saturate-100"}`}
                    draggable={false}
                  />
                )}
                <span className="absolute inset-0 rounded-full shadow-[inset_0_0_24px_rgba(0,0,0,.85)]" />
              </span>
              <span className={`font-display text-2xl font-bold uppercase tracking-[.08em] ${on ? "text-gold-300" : "text-[#eadfc4] group-hover:text-gold-300"}`}>{c.name}</span>
              <span className="flex justify-center gap-2">
                {c.ascendancies.map((a) => {
                  const ai = portrait(`Classes${a.name}`);
                  return (
                    <span
                      key={a.id}
                      title={a.name}
                      aria-label={a.name}
                      className="size-10 flex-none rounded-full border-2 border-[#4a3d22] bg-[#1c1a14] bg-cover bg-[50%_35%] shadow-[inset_0_0_8px_rgba(0,0,0,.8)]"
                      style={ai ? { backgroundImage: `url(${ai})` } : undefined}
                    />
                  );
                })}
              </span>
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
