// Main-thread client for the engine worker. Every call returns a promise; calls run in order.
import type { ClassInfo, GemInfo, GemInput, ItemDatabase, Snapshot } from "./types";
export type * from "./types";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class EngineClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  readonly ready: Promise<void>;

  constructor(worker?: Worker) {
    this.worker = worker ?? new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    let readyResolve!: () => void, readyReject!: (e: Error) => void;
    this.ready = new Promise((res, rej) => ((readyResolve = res), (readyReject = rej)));
    this.worker.onmessage = (ev) => {
      const { id, ok, result, error } = ev.data;
      if (id === 0) return ok ? readyResolve() : readyReject(new Error(error));
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      ok ? p.resolve(result) : p.reject(new Error(error));
    };
  }

  call<T = unknown>(cmd: string, ...args: unknown[]): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker.postMessage({ id, cmd, args });
    });
  }

  newBuild = () => this.call<Snapshot>("newBuild");
  importCode = (code: string, name?: string) => this.call<Snapshot>("importCode", code, name);
  exportCode = () => this.call<string>("exportCode");
  snapshot = () => this.call<Snapshot>("snapshot");
  setLevel = (level: number) => this.call<Snapshot>("setLevel", level);
  allocNode = (nodeId: number) => this.call<Snapshot>("allocNode", nodeId);
  addItem = (text: string) => this.call<Snapshot>("addItem", text);
  addSkillGroup = (text: string, makeMain = false) => this.call<Snapshot>("addSkillGroup", text, makeMain);
  addSkill = (gems: GemInput[], makeMain = true) => this.call<Snapshot>("addSkill", gems, makeMain);
  listGems = () => this.call<GemInfo[]>("listGems");
  listClasses = () => this.call<ClassInfo[]>("listClasses");
  selectClass = (classId: number) => this.call<Snapshot>("selectClass", classId);
  selectAscendancy = (ascendClassId: number) => this.call<Snapshot>("selectAscendancy", ascendClassId);
  /** equip PoB item text (DatabaseItem.raw or game Ctrl+C text); slot is a PoB slot name like "Helmet" */
  equipItem = (raw: string, slot?: string) => this.call<Snapshot>("equipItem", raw, slot);
  unequip = (slot: string) => this.call<Snapshot>("unequip", slot);
  itemDatabase = () => this.call<ItemDatabase>("itemDatabase");
  setMainSocketGroup = (index: number) => this.call<Snapshot>("setMainSocketGroup", index);
}
