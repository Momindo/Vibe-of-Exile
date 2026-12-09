import { PassiveTree } from "./tree/PassiveTree";

/** Step 4: the passive tree, drawn like the game. */
export function TreeScreen() {
  return (
    <section className="panel flex-1 overflow-hidden">
      <div className="panel-head">Passive tree</div>
      <PassiveTree mode="main" />
    </section>
  );
}
