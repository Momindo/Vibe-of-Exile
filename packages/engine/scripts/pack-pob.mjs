// Packs the parts of Path of Building PoE2 the engine needs (Lua sources and data, no art)
// plus our own Lua into one gzip file the engine unpacks into its in-memory filesystem.
// Format (before gzip): u32 indexLength | JSON index [{path, size}] | file bytes in index order.
// Usage: node pack-pob.mjs <pob-root> <out-file>
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const [pobRoot, outFile] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));

function walk(dir, filter, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, filter, out);
    else if (filter(p)) out.push(p);
  }
  return out;
}

const entries = [];
const add = (abs, path) => entries.push({ path, data: readFileSync(abs) });
const isLua = (p) => p.endsWith(".lua");
for (const p of walk(join(pobRoot, "src"), (p) => isLua(p) && !p.includes("/src/Export/"))) add(p, "/pob/" + relative(pobRoot, p));
for (const p of walk(join(pobRoot, "runtime/lua"), isLua)) add(p, "/pob/" + relative(pobRoot, p));
add(join(pobRoot, "manifest.xml"), "/pob/manifest.xml");
for (const p of walk(join(here, "../lua"), isLua)) add(p, "/pob/voe/" + relative(join(here, "../lua"), p));

const index = Buffer.from(JSON.stringify(entries.map((e) => ({ path: e.path, size: e.data.length }))));
const header = Buffer.alloc(4);
header.writeUInt32LE(index.length);
const raw = Buffer.concat([header, index, ...entries.map((e) => e.data)]);
const gz = gzipSync(raw, { level: 9 });
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, gz);
console.log(`${entries.length} files, ${(raw.length / 1e6).toFixed(1)} MB raw, ${(gz.length / 1e6).toFixed(1)} MB gzipped -> ${outFile}`);
