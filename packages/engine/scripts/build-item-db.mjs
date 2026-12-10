// Builds the item database the app browses: every unique and base item from Path of Building
// (stats, requirements, mods; MIT) joined with item art paths from RePoE (MIT, extracted from
// the game files). Optionally mirrors the icons so the site doesn't hotlink.
//
// Usage: node build-item-db.mjs <out.json> [--icons <dir>] [--repoe <url>]
//   --icons <dir>   download each item's icon (webp) into <dir>, keeping RePoE's Art/ paths
//   --repoe <url>   RePoE PoE2 export root (default https://repoe-fork.github.io/poe2)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const outFile = args[0];
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const iconDir = opt("--icons");
const repoe = (opt("--repoe") ?? "https://repoe-fork.github.io/poe2").replace(/\/$/, "");
if (!outFile) {
  console.error("usage: node build-item-db.mjs <out.json> [--icons <dir>] [--repoe <url>]");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const dist = (f) => join(here, "../dist", f);

// 1. Stats from Path of Building, through our own engine.
const { Engine } = await import(pathToFileURL(join(here, "../ts/engine.ts")).href).catch(async () =>
  import(pathToFileURL(join(here, "../ts/engine.js")).href),
);
const moduleFactory = (await import(pathToFileURL(dist("voe-engine.mjs")).href)).default;
const engine = await Engine.create({ moduleFactory, data: readFileSync(dist("pob.data")) });
const db = engine.call("itemDatabase");
console.log(`PoB ${db.pobVersion}: ${db.uniques.length} uniques, ${db.bases.length} bases`);

// 2. Art paths from RePoE.
async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}
let artByUnique = new Map();
let artByBase = new Map();
const gemArt = {};
const runeArt = {};
const gems = engine.call("listGems");
const runeNames = engine.call("listRuneNames");
try {
  const [uniques, bases] = await Promise.all([getJson(`${repoe}/uniques.min.json`), getJson(`${repoe}/base_items.min.json`)]);
  for (const u of Object.values(uniques)) {
    if (u.visual_identity?.dds_file && !u.is_alternate_art) artByUnique.set(u.name, u.visual_identity.dds_file);
  }
  // Gem art (the gem's own item picture), keyed by PoB gem id, which is the game's metadata id.
  // RePoE ids don't always match PoB's (supports especially), so fall back to the gem's name.
  const gemArtByName = new Map();
  for (const [id, b] of Object.entries(bases)) {
    const dds = b.visual_identity?.dds_file;
    if (!dds || !/Gems\//.test(id + dds)) continue;
    for (const n of [b.name, b.name?.replace(/ Support$/, ""), b.name?.replace(/^Uncut .*/, "")]) {
      if (n && !gemArtByName.has(n)) gemArtByName.set(n, dds);
    }
  }
  const missed = [];
  for (const g of gems) {
    const dds = bases[g.id]?.visual_identity?.dds_file ?? gemArtByName.get(g.name) ?? gemArtByName.get(`${g.name} Support`);
    if (dds) gemArt[g.id] = dds.replace(/\.dds$/i, ".webp");
    else missed.push(g.name);
  }
  console.log(`RePoE: art for ${Object.keys(gemArt).length} of ${gems.length} gems; no art for e.g. ${missed.slice(0, 12).join(", ")}`);
  const sample = Object.entries(bases).filter(([id]) => /Support/.test(id)).slice(0, 3);
  console.log("RePoE support entries look like:", JSON.stringify(sample.map(([id, b]) => [id, b.name, b.item_class, b.visual_identity?.dds_file])));
  const runeByName = new Map(Object.values(bases).filter((b) => b.visual_identity?.dds_file).map((b) => [b.name, b.visual_identity.dds_file]));
  for (const n of runeNames) {
    const dds = runeByName.get(n);
    if (dds) runeArt[n] = dds.replace(/\.dds$/i, ".webp");
  }
  console.log(`RePoE: art for ${Object.keys(runeArt).length} of ${runeNames.length} runes and augments; missing e.g. ${runeNames.filter((n) => !runeArt[n]).slice(0, 8).join(", ")}`);
  for (const b of Object.values(bases)) {
    if (b.domain === "item" && b.visual_identity?.dds_file && !artByBase.has(b.name)) artByBase.set(b.name, b.visual_identity.dds_file);
  }
  console.log(`RePoE: art for ${artByUnique.size} uniques, ${artByBase.size} bases`);
} catch (e) {
  console.warn(`Could not load RePoE (${e.message}); items will have no art.`);
}
const toWebp = (dds) => dds.replace(/\.dds$/i, ".webp");

let withArt = 0;
for (const item of db.uniques) {
  const dds = artByUnique.get(item.name) ?? artByBase.get(item.base);
  if (dds) (item.icon = toWebp(dds)), withArt++;
}
for (const item of db.bases) {
  const dds = artByBase.get(item.name);
  if (dds) (item.icon = toWebp(dds)), withArt++;
}
console.log(`Art matched for ${withArt} of ${db.uniques.length + db.bases.length} items`);

// 3. Optionally mirror the icons.
if (iconDir) {
  const paths = [...new Set([...db.uniques, ...db.bases].map((i) => i.icon).concat(Object.values(gemArt), Object.values(runeArt)).filter(Boolean))];
  let done = 0, failed = 0;
  const queue = [...paths];
  async function worker() {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const target = join(iconDir, p);
      if (existsSync(target)) { done++; continue; }
      try {
        const res = await fetch(`${repoe}/${p}`);
        if (!res.ok) throw new Error(String(res.status));
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, Buffer.from(await res.arrayBuffer()));
        done++;
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 16 }, worker));
  console.log(`Icons: ${done} saved, ${failed} failed -> ${iconDir}`);
}

db.gemArt = gemArt;
db.runeArt = runeArt;
db.generatedAt = new Date().toISOString();
db.sources = {
  stats: `Path of Building Community (PoE2) ${db.pobVersion}, MIT`,
  art: `RePoE (${repoe}), MIT; art (c) Grinding Gear Games`,
};
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(db));
console.log(`Wrote ${outFile}`);
