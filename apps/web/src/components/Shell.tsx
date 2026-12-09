import { useEffect, useState } from "react";
import { bannerEntries, stepWarningCounts } from "../data/requirements";
import { STEPS, engine, useBuild, type StepId } from "../store";

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden>
      <path d="M14 2 26 14 14 26 2 14Z" fill="none" stroke="var(--color-gold-400)" strokeWidth="2" />
      <path d="M14 8 20 14 14 20 8 14Z" fill="var(--color-gold-400)" />
    </svg>
  );
}

export function AppBar() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const undo = useBuild((s) => s.undo);
  const canUndo = useBuild((s) => s.undoStack.length > 0);
  const busy = useBuild((s) => s.busy);
  const [level, setLevel] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => setLevel(snapshot ? String(snapshot.level) : ""), [snapshot?.level]);

  const commitLevel = () => {
    const n = Math.round(Number(level));
    if (snapshot && Number.isFinite(n) && n >= 1 && n <= 100 && n !== snapshot.level) apply(() => engine.setLevel(n));
    else if (snapshot) setLevel(String(snapshot.level));
  };

  const copyCode = async () => {
    const code = await engine.exportCode();
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const asc = snapshot?.ascendancyName && snapshot.ascendancyName !== "None" ? snapshot.ascendancyName : null;

  return (
    <header className="flex h-11 flex-none items-center gap-3 border-b border-ink-750 bg-ink-925 px-3.5">
      <Logo />
      <span className="font-display text-base font-bold tracking-[.06em]">VIBE OF EXILE</span>
      {snapshot && (
        <>
          <span className="h-5 w-px bg-ink-700" />
          <span className="font-semibold">{snapshot.className}</span>
          {asc && <span className="text-ink-400">· {asc}</span>}
          <label className="flex items-center gap-1.5 text-ink-400">
            Lv
            <input
              type="number"
              min={1}
              max={100}
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              onBlur={commitLevel}
              onKeyDown={(e) => e.key === "Enter" && commitLevel()}
              aria-label="Character level"
              className="field h-7 w-14 px-1.5 tabular-nums"
            />
          </label>
          <span className="flex-1" />
          {busy && <span className="size-2 animate-pulse rounded-full bg-gold-400" role="status" aria-label="Calculating" />}
          <button className="btn" onClick={undo} disabled={!canUndo || busy}>Undo</button>
          <button className="btn" onClick={() => useBuild.setState({ snapshot: null, previous: null, undoStack: [], step: "class" })}>
            New / import
          </button>
          <button className="btn btn-gold" onClick={copyCode} disabled={busy}>{copied ? "Copied" : "Copy build code"}</button>
        </>
      )}
    </header>
  );
}

export function StepBar() {
  const step = useBuild((s) => s.step);
  const setStep = useBuild((s) => s.setStep);
  const snapshot = useBuild((s) => s.snapshot);
  const counts = stepWarningCounts(snapshot);
  const done: Partial<Record<StepId, boolean>> = {
    class: !!snapshot && snapshot.classId > 0,
    items: !!snapshot && snapshot.items.length > 0,
    skills: !!snapshot && snapshot.skills.length > 0,
    tree: !!snapshot && snapshot.allocatedNodes.length > 1,
    ascendancy: !!snapshot && snapshot.ascendClassId > 0,
  };

  return (
    <nav aria-label="Build steps" className="flex flex-none items-center overflow-x-auto border-b border-ink-750 bg-[#0d1015] px-2">
      {STEPS.map((s, i) => {
        const on = s.id === step;
        const n = counts[s.id];
        return (
          <div key={s.id} className="flex items-center">
            {i > 0 && <span aria-hidden className="text-ink-500">›</span>}
            <button
              onClick={() => setStep(s.id)}
              aria-current={on ? "step" : undefined}
              className={`flex h-12 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-[13px] font-semibold ${
                on ? "border-gold-400 bg-ink-850 text-gold-300" : "border-transparent text-ink-400 hover:text-ink-200"
              }`}
            >
              <span className={`inline-flex size-5 items-center justify-center rounded-full border text-[11px] ${on ? "border-gold-400" : "border-ink-500"}`}>
                {i + 1}
              </span>
              {s.label}
              {n ? (
                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-[#1a0705]" aria-label={`${n} requirement problems`}>
                  {n}
                </span>
              ) : done[s.id] ? (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-label="done"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="var(--color-ok)" strokeWidth="2" /></svg>
              ) : null}
            </button>
          </div>
        );
      })}
      <span className="flex-1" />
      <span className="pr-2 text-xs text-ink-400">Path of Building {__POB_VERSION__} data</span>
    </nav>
  );
}

/** Red bar under the steps whenever an item or gem can't be used. */
export function RequirementBanner() {
  const snapshot = useBuild((s) => s.snapshot);
  const setStep = useBuild((s) => s.setStep);
  const entries = bannerEntries(snapshot);
  if (!snapshot || entries.length === 0) return null;
  const s = snapshot.stats;
  const shown = entries.slice(0, 4);
  return (
    <div role="alert" className="flex min-h-[38px] flex-none flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-[#6b2a22] bg-danger-bg px-3.5 py-1 text-danger-fg">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
        <path d="M9 1.5 17 16H1Z" fill="var(--color-danger)" />
        <path d="M9 6.5v4.5M9 12.8v1.4" stroke="#1a0705" strokeWidth="1.8" />
      </svg>
      <b className="text-white">
        {entries.length} requirement{entries.length > 1 ? "s" : ""} not met. {entries.length > 1 ? "These give" : "It gives"} no stats until fixed.
      </b>
      {shown.map((e, i) => {
        const [need, what] = e.text.split(" ");
        const have = what === "Level" ? snapshot.level : (s[what] ?? 0);
        return (
          <span key={i} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="text-[#8c5a52]">·</span>}
            <button className="hover:underline" onClick={() => setStep(e.step)}>
              {e.source}: <b>{need} {what}</b>, you have {Math.floor(have)}
            </button>
          </span>
        );
      })}
      {entries.length > shown.length && <span className="text-[#ffb4a8]">and {entries.length - shown.length} more</span>}
    </div>
  );
}
