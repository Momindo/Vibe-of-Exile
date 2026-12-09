import { useEffect, useState } from "react";
import { engine, useBuild } from "../store";
import { Button } from "./Panel";

export function TopBar() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const undo = useBuild((s) => s.undo);
  const canUndo = useBuild((s) => s.undoStack.length > 0);
  const busy = useBuild((s) => s.busy);
  const [level, setLevel] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => setLevel(snapshot ? String(snapshot.level) : ""), [snapshot?.level]);

  const commitLevel = () => {
    const n = Number(level);
    if (snapshot && Number.isFinite(n) && n !== snapshot.level) apply(() => engine.setLevel(n));
  };

  const copyCode = async () => {
    const code = await engine.exportCode();
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-ink-700 bg-ink-950/90 px-5 py-3 backdrop-blur">
      <span className="font-semibold tracking-wide text-gold-400">Vibe of Exile</span>
      {snapshot && (
        <>
          <span className="text-sm text-ink-400">
            {snapshot.ascendancyName && snapshot.ascendancyName !== "None" ? snapshot.ascendancyName : snapshot.className}
          </span>
          <label className="flex items-center gap-2 text-sm text-ink-400">
            Level
            <input
              type="number"
              min={1}
              max={100}
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              onBlur={commitLevel}
              onKeyDown={(e) => e.key === "Enter" && commitLevel()}
              className="w-16 rounded-md border border-ink-600 bg-ink-900 px-2 py-1 text-ink-200 focus:border-gold-500 focus:outline-none"
            />
          </label>
          <div className="ml-auto flex items-center gap-2">
            {busy && <span className="size-2 animate-pulse rounded-full bg-gold-500" role="status" aria-label="Calculating" />}
            <Button onClick={undo} disabled={!canUndo || busy}>Undo</Button>
            <Button onClick={copyCode} disabled={busy}>{copied ? "Copied" : "Copy build code"}</Button>
            <Button onClick={() => useBuild.setState({ snapshot: null, previous: null, undoStack: [] })}>Close build</Button>
          </div>
        </>
      )}
    </header>
  );
}
