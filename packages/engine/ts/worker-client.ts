// Main-thread client for the engine worker. Every call returns a promise; calls run in order.
import type { ClassInfo, ConfigSection, CraftSpec, DatabaseItem, GemInfo, GemInput, GemTooltip, ItemDatabase, ItemEditorState, SkillDps, SkillOptionKey, Snapshot, TreeLayout } from "./types";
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
  /** attributeIndex 1 Str, 2 Dex, 3 Int: what attribute nodes on the path give */
  allocNode = (nodeId: number, attributeIndex?: number) => this.call<Snapshot>("allocNode", nodeId, attributeIndex);
  deallocNode = (nodeId: number) => this.call<Snapshot>("deallocNode", nodeId);
  setAttributeNode = (nodeId: number, attributeIndex: number) => this.call<Snapshot>("setAttributeNode", nodeId, attributeIndex);
  /** nodes a click would allocate (or remove, for an allocated node) */
  nodePath = (nodeId: number) => this.call<number[]>("nodePath", nodeId);
  treeLayout = () => this.call<TreeLayout>("treeLayout");
  gemTooltip = (gem: string, level: number) => this.call<GemTooltip>("gemTooltip", gem, level);
  addGemToGroup = (group: number, gem: string, level = 20) => this.call<Snapshot>("addGemToGroup", group, gem, level);
  removeGem = (group: number, gemIndex: number) => this.call<Snapshot>("removeGem", group, gemIndex);
  setGemLevel = (group: number, gemIndex: number, level: number) => this.call<Snapshot>("setGemLevel", group, gemIndex, level);
  toggleGem = (group: number, gemIndex: number) => this.call<Snapshot>("toggleGem", group, gemIndex);
  removeSkillGroup = (group: number) => this.call<Snapshot>("removeSkillGroup", group);
  /** Read item text (database raw, PoB or game Ctrl+C) into the item editor's fields. */
  itemEditor = (raw: string) => this.call<ItemEditorState>("itemEditor", raw);
  /** Build an item from the editor's fields; the result's raw can be equipped. */
  craftItem = (spec: CraftSpec) => this.call<DatabaseItem>("craftItem", spec);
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
  /** PoB's main-skill pickers: skill in group, part, stat set, stages, mines, minion */
  setMainSkillOption = (key: SkillOptionKey, value: number | string) => this.call<Snapshot>("setMainSkillOption", key, value);
  setIncludeInFullDPS = (group: number, include: boolean) => this.call<Snapshot>("setIncludeInFullDPS", group, include);
  /** every skill group's DPS on its own (one PoB pass per group) */
  skillDps = () => this.call<SkillDps[]>("skillDps");
  /** PoB's configuration options that matter for this build */
  configOptions = () => this.call<ConfigSection[]>("configOptions");
  /** null resets to PoB's default */
  setConfig = (key: string, value: boolean | number | string | null) => this.call<Snapshot>("setConfig", key, value);
}
