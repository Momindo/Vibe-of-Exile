import type { Snapshot } from "@voe/engine/worker-client";
import { ATTRS, attributeNeeds, type Attr } from "../data/requirements";
import { formatDelta, formatStat, type StatFormat } from "../stats";
import { useBuild } from "../store";

const ATTR_COLOR: Record<Attr, string> = { Str: "var(--color-str)", Dex: "var(--color-dex)", Int: "var(--color-int)" };

/** Right-hand panel: attributes against what the build needs, then key numbers with the last change's delta. */
export function CharacterPanel() {
  const snapshot = useBuild((s) => s.snapshot);
  const previous = useBuild((s) => s.previous);
  if (!snapshot) return null;
  const needs = attributeNeeds(snapshot);
  const mainSkill = snapshot.skills.find((g) => g.main);
  const dpsLabel = mainSkill ? `${mainSkill.gems.find((g) => !g.support)?.name ?? mainSkill.label} DPS` : "Hit DPS";

  return (
    <aside aria-label="Character" className="panel w-[290px] flex-none overflow-y-auto">
      <div className="panel-head">Character</div>
      <div className="flex flex-col gap-2.5 px-3 py-2.5">
        <div className="label-caps">Attributes</div>
        <div className="flex flex-col gap-1.5">
          {ATTRS.map((a) => {
            const { have, need } = needs[a];
            const short = need > have;
            const pct = need > 0 ? Math.min(100, (have / need) * 100) : 100;
            return (
              <div key={a} className={`rounded-[5px] border px-2.5 py-1.5 ${short ? "border-danger bg-danger-bg" : "border-ink-700 bg-ink-850"}`}>
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-[13px] font-bold tracking-[.08em]" style={{ color: ATTR_COLOR[a] }}>{a.toUpperCase()}</span>
                  <span className="text-[15px] font-bold tabular-nums">
                    {Math.floor(have)}
                    {need > 0 && <span className="text-xs font-medium text-ink-400"> / {need} needed</span>}
                  </span>
                </div>
                <div className="mt-1.5 h-[5px] rounded-full bg-[#232833]">
                  <div className="h-[5px] rounded-full" style={{ width: `${pct}%`, background: short ? "var(--color-danger)" : ATTR_COLOR[a] }} />
                </div>
                {short && <div className="mt-1 text-[11.5px] font-semibold text-[#ff9d8f]">Short by {need - Math.floor(have)}</div>}
              </div>
            );
          })}
        </div>

        <div className="label-caps mt-0.5">Offence</div>
        <div>
          <Row s={snapshot} p={previous} k="TotalDPS" label={dpsLabel} f="dec1" />
          <Row s={snapshot} p={previous} k="TotalDot" label="Damage over time" f="dec1" hideZero />
          <Row s={snapshot} p={previous} k="AverageHit" label="Average hit" f="dec1" />
          <Row s={snapshot} p={previous} k="Speed" label="Uses per second" f="dec1" />
          <Row s={snapshot} p={previous} k="CritChance" label="Crit chance" f="pct" />
          <Row s={snapshot} p={previous} k="HitChance" label="Hit chance" f="pct" />
        </div>

        <div className="label-caps">Defence</div>
        <div>
          <Row s={snapshot} p={previous} k="Life" label="Life" f="int" />
          <Row s={snapshot} p={previous} k="EnergyShield" label="Energy shield" f="int" hideZero />
          <Row s={snapshot} p={previous} k="Mana" label="Mana" f="int" />
          <Row s={snapshot} p={previous} k="Spirit" label="Spirit" f="int" />
          <Row s={snapshot} p={previous} k="Armour" label="Armour" f="int" hideZero />
          <Row s={snapshot} p={previous} k="Evasion" label="Evasion" f="int" hideZero />
          <Row s={snapshot} p={previous} k="TotalEHP" label="Effective health" f="int" />
        </div>

        <div className="label-caps">Resistances</div>
        <div className="grid grid-cols-4 gap-1 text-center font-bold tabular-nums">
          {(
            [
              ["FireResist", "Fire", "#2a140c", "var(--color-fire)"],
              ["ColdResist", "Cold", "#0e2030", "var(--color-cold)"],
              ["LightningResist", "Lightning", "#2a260c", "var(--color-lightning)"],
              ["ChaosResist", "Chaos", "#24122a", "var(--color-chaos)"],
            ] as const
          ).map(([k, label, bg, fg]) => {
            const v = snapshot.stats[k] ?? 0;
            const low = v < (k === "ChaosResist" ? 0 : 75);
            return (
              <div
                key={k}
                title={`${label} resistance${low ? " (below cap)" : ""}`}
                className="rounded py-1.5"
                style={{ background: low ? "var(--color-danger-bg)" : bg, color: low ? "#ff9d8f" : fg, outline: low ? "1px solid var(--color-danger)" : undefined }}
              >
                {Math.round(v)}%
              </div>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] leading-snug text-ink-400">
          Blue and orange show what your last change did. Numbers come from Path of Building.
        </p>
      </div>
    </aside>
  );
}

function Row({ s, p, k, label, f, hideZero }: { s: Snapshot; p: Snapshot | null; k: string; label: string; f: StatFormat; hideZero?: boolean }) {
  const v = s.stats[k];
  if (v === undefined || (hideZero && !v)) return null;
  const before = p?.stats[k];
  const d = before !== undefined ? v - before : 0;
  const pct = before ? (d / Math.abs(before)) * 100 : 0;
  return (
    <div className="flex justify-between gap-2 py-[3px]">
      <span className="truncate text-ink-300">{label}</span>
      <span className="tabular-nums">
        {formatStat(v, f)}
        {Math.abs(d) > 1e-6 && (
          <span className={`ml-1 ${d > 0 ? "text-better" : "text-worse"}`}>
            {before && Math.abs(pct) >= 0.1 && Math.abs(pct) < 1000 && f !== "pct" ? `${d > 0 ? "+" : "−"}${Math.abs(pct).toFixed(1)}%` : formatDelta(d, f)}
          </span>
        )}
      </span>
    </div>
  );
}
