import { useState } from "react";
import { engine, useBuild } from "../store";
import { Button } from "./Panel";

export function Welcome() {
  const status = useBuild((s) => s.status);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const [code, setCode] = useState("");
  const ready = status === "ready";

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 px-6 py-16">
      <div>
        <h1 className="text-3xl font-semibold text-gold-400">Plan your Path of Exile 2 build</h1>
        <p className="mt-2 text-ink-400">
          Every number comes from Path of Building's own calculation engine, running right here in your browser.
        </p>
      </div>
      <form
        className="flex flex-col gap-3 rounded-xl border border-ink-700 bg-ink-900 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          apply(() => engine.importCode(code.trim()), { undoable: false });
        }}
      >
        <label htmlFor="pob-code" className="text-sm font-medium">Import a Path of Building code</label>
        <textarea
          id="pob-code"
          rows={4}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Paste a build code from Path of Building, pobb.in or a guide"
          className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-xs placeholder:text-ink-400 focus:border-gold-500 focus:outline-none"
        />
        <Button variant="primary" type="submit" disabled={!ready || busy || !code.trim()} className="self-end">
          Import build
        </Button>
      </form>
      <div className="flex items-center gap-3 text-sm text-ink-400">
        <span>or</span>
        <Button disabled={!ready || busy} onClick={() => apply(() => engine.newBuild(), { undoable: false })}>
          Start a new build
        </Button>
      </div>
      <EngineStatus />
    </div>
  );
}

function EngineStatus() {
  const status = useBuild((s) => s.status);
  const bootError = useBuild((s) => s.bootError);
  if (status === "ready") return null;
  if (status === "error") return <p role="alert" className="text-sm text-red-400">The calculation engine failed to start: {bootError}</p>;
  return (
    <p className="flex items-center gap-2 text-sm text-ink-400" role="status">
      <span className="size-2 animate-pulse rounded-full bg-gold-500" /> Loading Path of Building's engine…
    </p>
  );
}
