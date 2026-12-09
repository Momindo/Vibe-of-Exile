import { ItemsPanel } from "./components/ItemsPanel";
import { SkillsPanel } from "./components/SkillsPanel";
import { StatsPanel } from "./components/StatsPanel";
import { TopBar } from "./components/TopBar";
import { Welcome } from "./components/Welcome";
import { useBuild } from "./store";

export default function App() {
  const hasBuild = useBuild((s) => s.snapshot !== null);
  const lastError = useBuild((s) => s.lastError);
  const clearError = useBuild((s) => s.clearError);

  return (
    <div className="flex min-h-full flex-col">
      <TopBar />
      {lastError && (
        <div role="alert" className="flex items-start justify-between gap-4 border-b border-red-900 bg-red-950/60 px-5 py-2 text-sm text-red-300">
          <span>{lastError}</span>
          <button onClick={clearError} className="text-red-300 hover:text-red-100" aria-label="Dismiss error">✕</button>
        </div>
      )}
      <main className="flex-1">
        {hasBuild ? (
          <div className="mx-auto grid max-w-7xl gap-6 p-5 lg:grid-cols-[1fr_320px]">
            <div className="flex flex-col gap-6">
              <SkillsPanel />
              <ItemsPanel />
            </div>
            <StatsPanel />
          </div>
        ) : (
          <Welcome />
        )}
      </main>
      <footer className="border-t border-ink-800 px-5 py-3 text-xs text-ink-400">
        Calculations by{" "}
        <a className="underline hover:text-gold-400" href="https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2">Path of Building Community</a>.
        Not affiliated with or endorsed by Grinding Gear Games.
      </footer>
    </div>
  );
}
