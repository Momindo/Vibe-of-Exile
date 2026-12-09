import { useBuild } from "../store";
import { STAT_GROUPS, formatDelta, formatStat } from "../stats";

export function StatsPanel() {
  const snapshot = useBuild((s) => s.snapshot);
  const previous = useBuild((s) => s.previous);
  if (!snapshot) return null;
  return (
    <aside aria-label="Character stats" className="flex flex-col gap-5">
      {STAT_GROUPS.map((group) => {
        const rows = group.stats.filter((d) => {
          const v = snapshot.stats[d.key];
          return v !== undefined && !(d.hideZero && v === 0);
        });
        if (rows.length === 0) return null;
        return (
          <section key={group.title}>
            <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-400">{group.title}</h2>
            <dl className="divide-y divide-ink-800 rounded-lg border border-ink-700 bg-ink-900">
              {rows.map((d) => {
                const value = snapshot.stats[d.key]!;
                const before = previous?.stats[d.key];
                const delta = before === undefined ? 0 : value - before;
                const better = (d.higherIsBetter ?? true) ? delta > 0 : delta < 0;
                return (
                  <div key={d.key} className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-sm">
                    <dt className="text-ink-400">{d.label}</dt>
                    <dd className="flex items-baseline gap-2 tabular-nums">
                      {Math.abs(delta) > 1e-9 && (
                        <span className={`text-xs ${better ? "text-emerald-400" : "text-red-400"}`}>{formatDelta(delta, d.format)}</span>
                      )}
                      <span className={`font-medium ${d.color ?? "text-ink-200"}`}>{formatStat(value, d.format)}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
    </aside>
  );
}
