import { create } from "zustand";
import { EngineClient, type Snapshot } from "@voe/engine/worker-client";

export const engine = new EngineClient();

type Status = "booting" | "ready" | "error";

/** Steps of the guided build flow, in order. */
export const STEPS = [
  { id: "class", label: "Class" },
  { id: "items", label: "Items" },
  { id: "skills", label: "Skills" },
  { id: "tree", label: "Passive tree" },
  { id: "ascendancy", label: "Ascendancy" },
  { id: "damage", label: "Damage" },
  { id: "summary", label: "Summary" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];

interface BuildState {
  status: Status;
  bootError?: string;
  /** current build as PoB sees it; null until a build is started or imported */
  snapshot: Snapshot | null;
  /** snapshot before the last change, for stat deltas */
  previous: Snapshot | null;
  busy: boolean;
  lastError?: string;
  step: StepId;
  setStep: (step: StepId) => void;
  /** build codes before each change, newest last */
  undoStack: string[];
  /** run a change against the engine; records undo and deltas */
  apply: (change: () => Promise<Snapshot>, opts?: { undoable?: boolean }) => Promise<boolean>;
  undo: () => Promise<void>;
  clearError: () => void;
}

export const useBuild = create<BuildState>((set, get) => ({
  status: "booting",
  snapshot: null,
  previous: null,
  busy: false,
  undoStack: [],
  step: "class",
  setStep: (step) => set({ step }),

  apply: async (change, { undoable = true } = {}) => {
    set({ busy: true, lastError: undefined });
    try {
      const before = get().snapshot;
      const code = undoable && before ? await engine.exportCode() : null;
      const next = await change();
      set((s) => ({
        snapshot: next,
        previous: before,
        undoStack: code ? [...s.undoStack.slice(-49), code] : s.undoStack,
      }));
      return true;
    } catch (e) {
      set({ lastError: (e as Error).message });
      return false;
    } finally {
      set({ busy: false });
    }
  },

  undo: async () => {
    const stack = get().undoStack;
    const code = stack[stack.length - 1];
    if (!code) return;
    set({ undoStack: stack.slice(0, -1) });
    await get().apply(() => engine.importCode(code), { undoable: false });
  },

  clearError: () => set({ lastError: undefined }),
}));

engine.ready.then(
  () => useBuild.setState({ status: "ready" }),
  (e: Error) => useBuild.setState({ status: "error", bootError: e.message }),
);
