# Vibe of Exile

**Try it:** https://momindo.github.io/Vibe-of-Exile/

An open-source Path of Exile 2 build planner with the depth of [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) and a modern, easy UI. Runs in the browser, with a desktop app to follow.

## How it works

Vibe of Exile does not re-implement Path of Building's math. It runs Path of Building PoE2 itself, unmodified, inside the app:

```
React UI  ──commands──▶  Web Worker  ──▶  Lua 5.2 (WebAssembly)  ──▶  Path of Building PoE2 (headless)
          ◀─snapshots──              ◀──  lua/VoeApi.lua (JSON command API)
```

* **PoB owns the build.** The UI sends commands (`importCode`, `setLevel`, `addItem`, `addSkill`, …) and renders the JSON snapshot PoB returns. Tree pathing, item parsing, gem rules and every calculation are PoB's own code, so numbers match PoB and we pick up its fixes each league by bumping a submodule.
* **Lua runtime.** PoB targets LuaJIT, which can't run in WebAssembly. We compile Lua 5.2 (the [atty303/lua](https://github.com/atty303/lua) fork pob-web uses) with Emscripten and patch its parser for the LuaJIT 2.1 syntax PoB now uses (`?.`, `continue`, `|a, b| -> expr`). See `packages/engine/patches/`.
* **Verified against PoB's own tests.** `pnpm --filter @voe/engine test:pob-specs` runs PoB's own test suite on our runtime: 1118 pass and 8 fail (18 are marked pending upstream). None of the 8 are calculations on our side: 4 cover PoB's data exporter, which we don't ship, 2 mock the trade site, 1 depends on LuaJIT's table iteration order in a UI list, and 1 still points at a 0.5 tree passive that the 1.0 tree removed (an upstream test to update).
* **Official passive tree.** The tree is Path of Exile 2's 1.0 tree from Grinding Gear's [official export](https://github.com/grindinggear/poe2-skilltree-export) (`vendor/poe2-skilltree-export`), which PoB's own 1.0 tree data is generated from. Its sprite sheets give the node icons, frames, class and ascendancy art; where PoB ships the same art at full size we use that. Builds saved on an older tree are moved to the current one on import, and the app lists any allocated passives that were dropped.

## Repository layout

| Path | What it is |
| --- | --- |
| `apps/web` | The web app (Vite, React, Tailwind, Zustand) |
| `packages/engine` | WASM engine: C host (`src/host.c`), Lua API (`lua/`), TypeScript client and worker (`ts/`) |
| `vendor/` | Git submodules: PathOfBuilding-PoE2 (pinned commit), poe2-skilltree-export (GGG's official tree), lua, luautf8, zlib |

## Developing

Requirements: Node 22+, pnpm 10, a C compiler, and [Emscripten](https://emscripten.org/docs/getting_started/downloads.html) (`emcc` on your PATH).

```sh
git clone --recurse-submodules https://github.com/Momindo/Vibe-of-Exile
cd Vibe-of-Exile
pnpm install
pnpm build:engine      # builds dist/voe-engine.wasm and dist/pob.data
pnpm build:items       # item database (and item art links) for the web app
pnpm build:art         # passive tree art from GGG's export (plus PoB's full-size textures) and gem art, as WebP sheets (needs: pip install zstandard pillow)
pnpm dev               # http://localhost:5173
pnpm test              # engine tests in Node
```

To update Path of Building: check out a newer release tag (or dev commit) in `vendor/PathOfBuilding-PoE2`, rebuild the engine, and run the tests plus `test:pob-specs`. When GGG publishes a new tree, check out the new commit in `vendor/poe2-skilltree-export` and rerun `pnpm build:art` (PoB needs the matching `TreeData/<version>` for the engine).

## Status

Early. Today you can import or export a PoB build code, set level, add skills and paste items, and see PoB's offence and defence numbers update with deltas. Next up: the passive tree, item and gem browsers, configuration, and the desktop app. See the [v1 plan](https://claude.ai/artifact/J1xZwJ74A2BXX9WXr1P3f2).

## License

MIT. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for the projects we build on.
