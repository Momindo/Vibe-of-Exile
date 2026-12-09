import { useState } from "react";
import { engine, useBuild } from "../store";
import { Logo } from "./Shell";

/** Start screen: a new build begins at step 1 (Class); an imported one opens on Items. */
export function Welcome() {
  const status = useBuild((s) => s.status);
  const bootError = useBuild((s) => s.bootError);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const [code, setCode] = useState("");
  const ready = status === "ready";

  const start = async () => {
    if (await apply(() => engine.newBuild(), { undoable: false })) useBuild.setState({ step: "class" });
  };
  const importBuild = async () => {
    if (await apply(() => engine.importCode(code.trim()), { undoable: false })) useBuild.setState({ step: "items" });
  };

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="grid w-full max-w-4xl gap-3 md:grid-cols-2">
        <div className="md:col-span-2 mb-2 flex items-center gap-3">
          <Logo />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-[.04em]">Plan a Path of Exile 2 build</h1>
            <p className="text-ink-400">Every number comes from Path of Building's own engine, running on your machine.</p>
          </div>
        </div>
        <section className="panel">
          <div className="panel-head">New build</div>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <ol className="flex flex-col gap-1.5 text-ink-300">
              {["Class", "Items", "Skills", "Passive tree", "Ascendancy"].map((s, i) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="inline-flex size-5 items-center justify-center rounded-full border border-ink-500 text-[11px]">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            <p className="text-xs text-ink-400">Unmet attribute and level requirements show in red at every step.</p>
            <button className="btn btn-gold mt-auto" disabled={!ready || busy} onClick={start}>Start a new build</button>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">Import</div>
          <form className="flex flex-1 flex-col gap-3 p-4" onSubmit={(e) => (e.preventDefault(), importBuild())}>
            <label htmlFor="pob-code" className="text-ink-300">Paste a Path of Building code from PoB, pobb.in or a guide.</label>
            <textarea
              id="pob-code"
              rows={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="eNrtfWt327i..."
              className="field h-auto flex-1 py-2 font-mono text-xs"
            />
            <button className="btn btn-gold" type="submit" disabled={!ready || busy || !code.trim()}>Import build</button>
          </form>
        </section>
        <div className="md:col-span-2" role="status">
          {status === "booting" && (
            <p className="flex items-center gap-2 text-ink-400">
              <span className="size-2 animate-pulse rounded-full bg-gold-400" /> Loading Path of Building's engine…
            </p>
          )}
          {status === "error" && <p role="alert" className="text-danger">The calculation engine failed to start: {bootError}</p>}
        </div>
      </div>
    </div>
  );
}
