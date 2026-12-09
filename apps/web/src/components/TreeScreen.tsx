import { useBuild } from "../store";
import { Empty } from "./ClassPicker";

/** Step 4. The interactive tree (PixiJS) is the next milestone; imported builds already keep their allocations. */
export function TreeScreen() {
  const snapshot = useBuild((s) => s.snapshot);
  if (!snapshot) return null;
  return (
    <section className="panel flex-1">
      <div className="panel-head">
        Passive tree
        <span className="flex-1" />
        <span className="font-sans text-xs font-medium normal-case tracking-normal text-ink-400">Tree {snapshot.treeVersion}</span>
      </div>
      <div className="flex flex-1 items-center justify-center bg-[radial-gradient(ellipse_at_50%_50%,#15171d,#0a0c10_70%)] p-6">
        <div className="max-w-md">
          <Empty>
            <div className="font-display text-lg font-bold text-ink-200">{snapshot.allocatedNodes.length} passives allocated</div>
            The interactive passive tree is being built next. Builds you import keep their tree, and it counts toward every number you see.
          </Empty>
        </div>
      </div>
    </section>
  );
}
