import { useBuild } from "../store";
import { STAT_GROUPS, formatDelta, formatStat } from "../stats";

/** Step 6: every stat group, side by side. */
export function SummaryScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  const previous = useBuild((s) => s.previous);
  if (!snapshot) return null;
  return (
    <section className="panel flex-1">
      <div className="panel-head">Summary</div>
      <div className="grid min-h-0 auto-rows-min grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-2.5 overflow-y-auto p-3">
        {STAT_GROUPS.map((group) => {
          const rows = group.stats.filter((d) => {
            const v = snapshot.stats[d.key];
            return v !== undefined && !(d.hideZero && v === 0);
          });
          if (rows.length === 0) return null;
          return (
            <div key={group.title} className="rounded-md border border-ink-700 bg-ink-850">
              <h2 className="border-b border-ink-700 px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[.12em] text-[#c9b27a]">{group.title}</h2>
              <dl>
                {rows.map((d) => {
                  const value = snapshot.stats[d.key]!;
                  const before = previous?.stats[d.key];
                  const delta = before === undefined ? 0 : value - before;
                  const better = (d.higherIsBetter ?? true) ? delta > 0 : delta < 0;
                  return (
                    <div key={d.key} className="flex items-baseline justify-between gap-3 border-b border-ink-750 px-3 py-1.5 last:border-0">
                      <dt className="text-ink-300">{d.label}</dt>
                      <dd className="flex items-baseline gap-2 tabular-nums">
                        {Math.abs(delta) > 1e-9 && <span className={`text-xs ${better ? "text-better" : "text-worse"}`}>{formatDelta(delta, d.format)}</span>}
                        <span className={`font-semibold ${d.color ?? "text-ink-200"}`}>{formatStat(value, d.format)}</span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}
