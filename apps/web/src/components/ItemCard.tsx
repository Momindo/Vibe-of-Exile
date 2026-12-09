import type { ItemInfo, Snapshot } from "@voe/engine/worker-client";
import { RARITY_BORDER, RARITY_TEXT, weaponDps } from "../data/items";
import { ItemIcon } from "./ItemIcon";

const nf1 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

/** In-game style item description: name header, properties, requirements, mods. */
export function ItemCard({ item, icon, snapshot }: { item: ItemInfo; icon?: string; snapshot?: Snapshot | null }) {
  const w = item.weapon;
  const a = item.armour;
  const unique = item.rarity === "UNIQUE";
  return (
    <div className={`w-full rounded-md border bg-ink-950 text-center text-[13px] shadow-2xl ${RARITY_BORDER[item.rarity] ?? "border-ink-600"}`}>
      <div className={`border-b px-3 py-2 ${RARITY_BORDER[item.rarity] ?? "border-ink-600"} bg-ink-900`}>
        <div className={`font-display text-base font-semibold ${RARITY_TEXT[item.rarity] ?? ""}`}>{item.name}</div>
        {unique && item.base !== item.name && <div className={RARITY_TEXT[item.rarity]}>{item.base}</div>}
      </div>
      <div className="flex flex-col gap-2 px-3 py-2">
        {icon && <ItemIcon icon={icon} alt="" frame={false} className="mx-auto h-24 w-24" />}
        <div className="text-ink-400">
          <div>{item.type}</div>
          {w && (
            <>
              {w.PhysicalMax ? <Prop label="Physical Damage" value={`${w.PhysicalMin}-${w.PhysicalMax}`} /> : null}
              {(["Fire", "Cold", "Lightning", "Chaos"] as const).map((t) =>
                w[`${t}Max`] ? <Prop key={t} label={`${t} Damage`} value={`${w[`${t}Min`]}-${w[`${t}Max`]}`} color={`text-${t.toLowerCase()}`} /> : null,
              )}
              {w.CritChance ? <Prop label="Critical Hit Chance" value={`${nf2.format(w.CritChance)}%`} /> : null}
              {w.AttackRate ? <Prop label="Attacks per Second" value={nf2.format(w.AttackRate)} /> : null}
              {weaponDps(item) > 0 && <Prop label="DPS" value={nf1.format(weaponDps(item))} />}
            </>
          )}
          {a && (
            <>
              {a.BlockChance ? <Prop label="Block chance" value={`${a.BlockChance}%`} /> : null}
              {a.Armour ? <Prop label="Armour" value={a.Armour} /> : null}
              {a.Evasion ? <Prop label="Evasion Rating" value={a.Evasion} /> : null}
              {a.EnergyShield ? <Prop label="Energy Shield" value={a.EnergyShield} /> : null}
            </>
          )}
        </div>
        <Requirements item={item} snapshot={snapshot} />
        {item.implicits.length > 0 && (
          <>
            <Sep />
            {item.implicits.map((l, i) => <div key={i} className="text-[#8fb0ff]">{l}</div>)}
          </>
        )}
        {item.explicits.length > 0 && (
          <>
            <Sep />
            {item.explicits.map((l, i) => <div key={i} className="text-[#8fb0ff]">{l}</div>)}
          </>
        )}
      </div>
    </div>
  );
}

function Prop({ label, value, color = "text-ink-200" }: { label: string; value: string | number; color?: string }) {
  return (
    <div>
      {label}: <span className={color}>{value}</span>
    </div>
  );
}

function Sep() {
  return <div className="mx-6 border-t border-ink-700" />;
}

/** Requirement line; parts the character doesn't meet are shown in red. */
export function Requirements({ item, snapshot }: { item: ItemInfo; snapshot?: Snapshot | null }) {
  const r = item.req;
  const parts: { label: string; value: number; ok: boolean }[] = [];
  const s = snapshot?.stats;
  if (r.level) parts.push({ label: "Level", value: r.level, ok: !snapshot || snapshot.level >= r.level });
  if (r.str) parts.push({ label: "Str", value: r.str, ok: !s || (s.Str ?? 0) >= r.str });
  if (r.dex) parts.push({ label: "Dex", value: r.dex, ok: !s || (s.Dex ?? 0) >= r.dex });
  if (r.int) parts.push({ label: "Int", value: r.int, ok: !s || (s.Int ?? 0) >= r.int });
  if (parts.length === 0) return null;
  return (
    <div className="text-ink-400">
      Requires{" "}
      {parts.map((p, i) => (
        <span key={p.label}>
          {i > 0 && ", "}
          {p.label} <span className={p.ok ? "text-ink-200" : "font-semibold text-danger"}>{p.value}</span>
        </span>
      ))}
    </div>
  );
}
