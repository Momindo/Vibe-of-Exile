// Web Worker that owns one Engine. Messages: {id, cmd, args} -> {id, ok, result | error}.
/// <reference lib="webworker" />
import { Engine } from "./engine";
import moduleFactory from "../dist/voe-engine.mjs";
import wasmUrl from "../dist/voe-engine.wasm?url";
import dataUrl from "../dist/pob.data?url";

declare const self: DedicatedWorkerGlobalScope;

const ready = (async () => {
  const data = await (await fetch(dataUrl)).arrayBuffer();
  return Engine.create({ moduleFactory, wasmUrl, data, onLog: (l) => console.debug("[engine]", l) });
})();

ready.then(
  () => self.postMessage({ id: 0, ok: true, result: "ready" }),
  (e) => self.postMessage({ id: 0, ok: false, error: String(e?.message ?? e) }),
);

self.onmessage = async (ev: MessageEvent<{ id: number; cmd: string; args: unknown[] }>) => {
  const { id, cmd, args } = ev.data;
  try {
    const engine = await ready;
    self.postMessage({ id, ok: true, result: engine.call(cmd, ...args) });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String((e as Error)?.message ?? e) });
  }
};
