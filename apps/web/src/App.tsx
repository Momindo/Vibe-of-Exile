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
