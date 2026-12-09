import { useState } from "react";
import { engine, useBuild } from "../store";
import { Button, Panel } from "./Panel";

const RARITY_COLOR: Record<string, string> = {
  NORMAL: "text-ink-200",
  MAGIC: "text-[#8888ff]",
  RARE: "text-[#ffff77]",
  UNIQUE: "text-[#af6025]",
};

export function ItemsPanel() {
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  if (!snapshot) return null;

  const add = async () => {
    if (await apply(() => engine.addItem(text))) {
      setText("");
      setAdding(false);
    }
  };

  return (
    <Panel title="Equipment" action={<Button onClick={() => setAdding((a) => !a)}>{adding ? "Cancel" : "Paste item"}</Button>}>
      {adding && (
        <form className="mb-4 flex flex-col gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
          <textarea
            autoFocus
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Copy an item in game with Ctrl+C and paste it here.\n\nItem Class: Quarterstaves\nRarity: Rare\n..."}
            aria-label="Item text"
            className="rounded-md border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-xs placeholder:text-ink-400 focus:border-gold-500 focus:outline-none"
          />
          <Button variant="primary" type="submit" disabled={busy || !text.trim()} className="self-end">Equip</Button>
        </form>
      )}
      {snapshot.items.length === 0 ? (
        <p className="text-sm text-ink-400">Nothing equipped.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {snapshot.items.map((item) => (
            <li key={item.slot} className="rounded-lg border border-ink-700 px-3 py-2">
              <div className="text-xs text-ink-400">{item.slot}</div>
              <div className={`truncate text-sm font-medium ${RARITY_COLOR[item.rarity] ?? "text-ink-200"}`} title={item.name}>{item.name}</div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
