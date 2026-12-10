// Vibe of Exile engine: Path of Building PoE2 running on Lua 5.2 in WebAssembly.
// Works in browsers, web workers and Node. One Engine = one PoB instance = one build.
import type { ClassInfo, ConfigSection, CraftSpec, DatabaseItem, GemInfo, GemInput, GemTooltip, ItemDatabase, ItemEditorState, SkillDps, SkillOptionKey, Snapshot, TreeLayout } from "./types";
export type * from "./types";

type EmscriptenModule = {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array): void;
    chdir(path: string): void;
  };
  ccall(name: string, ret: "string", argTypes: string[], args: unknown[]): string;
};

export interface EngineOptions {
  /** gzipped bundle produced by scripts/pack-pob.mjs (dist/pob.data) */
  data: ArrayBuffer | Uint8Array;
  /** Emscripten module factory, from dist/voe-engine.mjs */
  moduleFactory: (opts?: Record<string, unknown>) => Promise<EmscriptenModule>;
  /** where the .wasm file lives, for bundlers that rename it */
  wasmUrl?: string;
  onLog?: (line: string) => void;
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== "undefined") {
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const zlib = await import("node:zlib");
  return new Uint8Array(zlib.gunzipSync(bytes));
}

function unpackInto(fs: EmscriptenModule["FS"], raw: Uint8Array) {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const indexLength = view.getUint32(0, true);
  const index: { path: string; size: number }[] = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + indexLength)));
  const made = new Set<string>();
  let offset = 4 + indexLength;
  for (const { path, size } of index) {
    const dir = path.slice(0, path.lastIndexOf("/"));
    if (!made.has(dir)) {
      fs.mkdirTree(dir);
      made.add(dir);
    }
    fs.writeFile(path, raw.subarray(offset, offset + size));
    offset += size;
  }
}

export class EngineError extends Error {}

export class Engine {
  private mod: EmscriptenModule;
  private constructor(mod: EmscriptenModule) {
    this.mod = mod;
  }

  static async create(opts: EngineOptions): Promise<Engine> {
    const mod = await opts.moduleFactory({
      print: (s: string) => opts.onLog?.(s),
      printErr: (s: string) => opts.onLog?.(s),
      ...(opts.wasmUrl ? { locateFile: (f: string) => (f.endsWith(".wasm") ? opts.wasmUrl : f) } : {}),
    });
    const bytes = opts.data instanceof Uint8Array ? opts.data : new Uint8Array(opts.data);
    unpackInto(mod.FS, await gunzip(bytes));
    mod.FS.mkdirTree("/user");
    mod.FS.chdir("/pob/src");
    const err = mod.ccall("voe_run", "string", ["string"], [
      'VOE_LUA_DIR = "/pob/voe"; VOE_USER_PATH = "/user"; VOE = dofile("/pob/voe/boot.lua"); return "ok"',
    ]);
    if (err !== "ok") throw new EngineError(`Engine failed to boot: ${err}`);
    return new Engine(mod);
  }

  /** Low-level: run one VoeApi command. */
  call<T = unknown>(cmd: string, ...args: unknown[]): T {
    const reply = JSON.parse(this.mod.ccall("voe_dispatch", "string", ["string"], [JSON.stringify({ cmd, args })]));
    if (!reply.ok) throw new EngineError(reply.error);
    return reply.result as T;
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
