import { useState } from "react";
import { CharacterPanel } from "./components/CharacterPanel";
import { DamageScreen } from "./components/damage/DamageScreen";
import { AscendancyPicker, ClassPicker } from "./components/ClassPicker";
import { ItemsScreen } from "./components/ItemsScreen";
import { AppBar, RequirementBanner, StepBar } from "./components/Shell";
import { SkillsScreen } from "./components/SkillsPanel";
import { SummaryScreen } from "./components/StatsPanel";
import { TreeScreen } from "./components/TreeScreen";
import { Welcome } from "./components/Welcome";
import { useBuild } from "./store";

const SCREENS = {
  class: ClassPicker,
  items: ItemsScreen,
  skills: SkillsScreen,
  tree: TreeScreen,
  ascendancy: AscendancyPicker,
  damage: DamageScreen,
  summary: SummaryScreen,
};

const version = (v: string) => v.replace("_", ".");

/** After importing a build made for an older passive tree: say it moved to the new tree and what didn't make it. */
function TreeConversionNotice() {
  const conv = useBuild((s) => s.snapshot?.treeConversion);
  const [dismissed, setDismissed] = useState("");
  const [open, setOpen] = useState(false);
  // every command returns a fresh snapshot, so compare by content
  const key = conv ? JSON.stringify(conv) : "";
  if (!conv || dismissed === key) return null;
  const n = conv.removed.length;
  return (
    <div role="status" className="flex flex-none items-start justify-between gap-4 border-b border-[#5a4a28] bg-[#1d180d] px-3.5 py-1.5 text-[#e8d3a0]">
      <div className="min-w-0">
        <span>
          This build was made for the {version(conv.from)} passive tree, so it was moved to the current {version(conv.to)} tree.{" "}
          {n === 0 ? `All ${conv.kept} passives carried over.` : `${conv.kept} passives carried over and ${n} ${n === 1 ? "was" : "were"} removed. Re-spend those points on the tree.`}
        </span>
        {n > 0 && (
          <button className="ml-2 text-gold-400 underline" onClick={() => setOpen(!open)}>{open ? "Hide list" : "Show which"}</button>
        )}
        {open && (
          <ul className="mt-1 columns-2 gap-6 text-[12.5px] text-[#cbbd98] md:columns-3">
            {conv.removed.map((r) => (
              <li key={r.id}>
                {r.name || `Passive ${r.id}`}{" "}
                <span className="text-ink-400">
                  {r.reason === "removed" ? "(no longer on the tree)" : r.reason === "changed" ? `(now ${r.newName})` : "(no longer connected)"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button onClick={() => setDismissed(key)} aria-label="Dismiss notice">✕</button>
    </div>
  );
}

export default function App() {
  const hasBuild = useBuild((s) => s.snapshot !== null);
  const step = useBuild((s) => s.step);
  const lastError = useBuild((s) => s.lastError);
  const clearError = useBuild((s) => s.clearError);
  const Screen = SCREENS[step];

  return (
    <div className="flex h-full flex-col">
      <AppBar />
      {hasBuild && <StepBar />}
      {hasBuild && <RequirementBanner />}
      {lastError && (
        <div role="alert" className="flex flex-none items-start justify-between gap-4 border-b border-[#6b2a22] bg-danger-bg px-3.5 py-1.5 text-danger-fg">
          <span>{lastError}</span>
          <button onClick={clearError} aria-label="Dismiss error">✕</button>
        </div>
      )}
      {hasBuild && <TreeConversionNotice />}
      {hasBuild ? (
        <main className="flex min-h-0 flex-1 gap-2 p-2">
          {/* like the game: character on the left, the open window (inventory, skills, tree) on the right */}
          <CharacterPanel />
          <Screen />
        </main>
      ) : (
        <Welcome />
      )}
      <footer className="flex-none border-t border-ink-750 bg-ink-925 px-3.5 py-1 text-[11px] text-ink-400">
        Calculations by{" "}
        <a className="underline hover:text-gold-400" href="https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2">Path of Building Community</a>. Item art via{" "}
        <a className="underline hover:text-gold-400" href="https://github.com/repoe-fork/repoe">RePoE</a>. Not affiliated with or endorsed by Grinding Gear Games.
      </footer>
    </div>
  );
}
