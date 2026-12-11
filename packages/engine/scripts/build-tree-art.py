#!/usr/bin/env python3
"""Turn the passive tree and gem art into web-friendly sprite sheets.

    python3 build-tree-art.py --export <GGG poe2-skilltree-export dir> [--hires <PoB TreeData dir>] <out dir>
    python3 build-tree-art.py <PoB TreeData dir (or TreeData/<version>)> <out dir>
    python3 build-tree-art.py --gems <PoB src/Data/Skills dir> <out dir>

--export reads Grinding Gear's official passive tree export (github.com/grindinggear/poe2-skilltree-export):
data.json plus assets/*.webp sprite sheets with TexturePacker-style *.json frame lists. PoB's own 1.0 tree is
generated from the same export. Sprite keys are renamed to the names PoB uses (frame:PSSkillFrame ->
PSSkillFrame, notableInactive:<icon> -> disabled:<icon>, startNode:MainCircle -> BGTree), and each class and
ascendancy portrait is also listed as Classes<Name>. The export's sheets are half scale, so with --hires the
script swaps in PoB's full-size game textures for any sprite that exists in both (same icon file or frame name).

The other modes decode PoB's zstd-compressed DDS texture arrays (BC1/BC7) using the `ddsCoords` table that
says which array layer (and crop) each sprite is.

Writes <out>/art.json ({"sheets": [...], "sprites": {key: [sheet, x, y, w, h]}, "backgrounds": {key: file}}),
<out>/sheet-N.webp, and <out>/bg/<name>.webp for the large class/ascendancy backgrounds.
Needs: pip install zstandard pillow
"""
import json
import math
import os
import struct
import sys

import zstandard
from PIL import Image

args = sys.argv[1:]
GEMS = "--gems" in args
EXPORT = "--export" in args
HIRES = args[args.index("--hires") + 1] if "--hires" in args else None
src, out = [a for a in args if not a.startswith("--") and a != HIRES]
os.makedirs(os.path.join(out, "bg"), exist_ok=True)


def parse_lua_table(text):
    """Minimal parser for PoB's generated Lua data tables (strings, numbers, nested tables)."""
    import re
    pos = 0

    def value():
        nonlocal pos
        t = tokens[pos]
        if t == "{":
            pos += 1
            obj, arr = {}, []
            while tokens[pos] != "}":
                if tokens[pos] == "[":
                    key = tokens[pos + 1]
                    key = json.loads(key) if key.startswith('"') else int(key)
                    pos += 4  # [ key ] =
                    obj[key] = value()
                elif tokens[pos + 1] == "=" and not tokens[pos].startswith('"'):
                    key = tokens[pos]
                    pos += 2
                    obj[key] = value()
                else:
                    arr.append(value())
                if tokens[pos] == ",":
                    pos += 1
            pos += 1
            if obj and all(isinstance(k, int) for k in obj):
                return [obj[k] for k in sorted(obj)]
            return obj if obj else arr
        pos += 1
        if t.startswith('"'):
            return json.loads(t)
        if t in ("true", "false"):
            return t == "true"
        return float(t) if "." in t else int(t)

    body = text[text.index("return") + 6 :]
    tokens = re.findall(r'"(?:[^"\\]|\\.)*"|[A-Za-z_][A-Za-z0-9_]*|-?\d+(?:\.\d+)?|[{}\[\]=,]', body)
    return value()


def dds_art(src, gems=False):
    """Sprites and backgrounds from PoB's DDS textures (tree version dir, or Data/Skills with gems=True)."""
    if gems:
        coords = parse_lua_table(open(os.path.join(src, "SkillAssets.lua")).read())["ddsCoords"]
    else:
        coords = json.load(open(os.path.join(src, "tree.json")))["ddsCoords"]

    # DXGI formats we meet: 71/72 = BC1, 98/99 = BC7, 28/87 = RGBA8/BGRA8
    BC = {71: (1, 8), 72: (1, 8), 98: (7, 16), 99: (7, 16)}


    def read_layers(path):
        """Yield (layer index from 1, PIL image of mip 0) for a DDS texture array."""
        raw = zstandard.ZstdDecompressor().decompressobj().decompress(open(path, "rb").read())
        assert raw[:4] == b"DDS ", path
        h = struct.unpack("<31I", raw[4:128])
        height, width, mips = h[2], h[3], max(1, h[6])
        fourcc = raw[84:88]
        offset = 128
        fmt, layers = None, 1
        if fourcc == b"DX10":
            fmt, _, _, layers, _ = struct.unpack("<5I", raw[128:148])
            offset = 148
        else:
            fmt = {b"DXT1": 71}.get(fourcc, 28)

        def mip_size(i):
            w, hh = max(1, width >> i), max(1, height >> i)
            if fmt in BC:
                return math.ceil(w / 4) * math.ceil(hh / 4) * BC[fmt][1]
            return w * hh * 4

        per_layer = sum(mip_size(i) for i in range(mips))
        for layer in range(layers):
            start = offset + layer * per_layer
            data = raw[start : start + mip_size(0)]
            if fmt in BC:
                img = Image.frombytes("RGBA", (width, height), data, "bcn", (BC[fmt][0],))
            else:
                img = Image.frombytes("RGBA", (width, height), data, "raw", "BGRA" if fmt == 87 else "RGBA")
            yield layer + 1, img


    # Which sprites we want. Skip what the planner doesn't draw (oils, legion, mastery effects).
    SKIP = ("oils_", "legion_", "mastery-active-effect", "jewel-sockets")
    sprites = {}  # key -> PIL image
    backgrounds = {}  # key -> PIL image (big, saved separately)
    for file, entries in coords.items():
        if file.startswith(SKIP):
            continue
        path = os.path.join(src, file)
        if not os.path.exists(path):
            print("missing", file)
            continue
        big = file.startswith(("ascendancy-background", "gem-backgrounds"))
        disabled = file.startswith("skills-disabled")
        by_layer = {}
        for key, v in entries.items():
            layer = v if isinstance(v, int) else v[4]
            by_layer.setdefault(layer, []).append((key, v))
        for layer, img in read_layers(path):
            for key, v in by_layer.get(layer, []):
                crop = img if isinstance(v, int) else img.crop((v[0], v[1], v[0] + v[2], v[1] + v[3]))
                name = ("disabled:" if disabled else "") + key
                if big:
                    backgrounds[key] = crop
                elif name not in sprites or crop.width > sprites[name].width:
                    sprites[name] = crop
        print(f"{file}: {sum(len(x) for x in by_layer.values())} sprites")
    return sprites, backgrounds


def newest_tree_dir(tree_data, need="tree.json"):
    """TreeData/<newest version> that has the given file."""
    versions = [d for d in os.listdir(tree_data) if d.replace("_", "").isdigit() and os.path.exists(os.path.join(tree_data, d, need))]
    best = max(versions, key=lambda d: tuple(map(int, d.split("_"))))
    print("PoB tree version", best)
    return os.path.join(tree_data, best)


def export_art(src):
    """Official GGG export: slice the ready-made WebP sheets."""
    data = json.load(open(os.path.join(src, "data.json")))
    assets = os.path.join(src, "assets")
    # classDuelist:Class0 is the class portrait, ClassN the Nth ascendancy (unnamed slots are unreleased ones)
    portrait_names = {}
    for c in data["classes"]:
        portrait_names[f"class{c['name']}:Class0"] = c["name"]
        for i, a in enumerate(c.get("ascendancies") or [], 1):
            if a.get("name"):
                portrait_names[f"class{c['name']}:Class{i}"] = a["name"]
    disabled_kinds = ("normalInactive", "notableInactive", "keystoneInactive")
    rename = {"startNode:MainCircle": "BGTree", "startNode:MainCircleActive": "BGTreeActive", "frame:AscendancyStartNode": "AscendancyMiddle"}
    sprites, backgrounds = {}, {}
    for fname in sorted(os.listdir(assets)):
        if not fname.endswith(".json"):
            continue
        sheet = json.load(open(os.path.join(assets, fname)))
        img = Image.open(os.path.join(assets, sheet["meta"]["image"])).convert("RGBA")
        n = 0
        for key, v in sheet["frames"].items():
            kind, _, name = key.partition(":")
            if kind in ("line", "jewelRadius", "masteryEffectActive", "masteryEffectInactive", "background"):
                continue  # drawn as vectors, or not drawn by the planner
            f = v["frame"]
            crop = img.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
            n += 1
            if key in rename and rename[key].startswith("BGTree"):
                backgrounds[rename[key]] = crop
            elif kind.startswith("class"):
                backgrounds[key] = crop
                if key in portrait_names:
                    backgrounds["Classes" + portrait_names[key]] = crop
            else:
                out_key = rename.get(key) or (("disabled:" + name) if kind in disabled_kinds else name)
                if out_key not in sprites or crop.width > sprites[out_key].width:
                    sprites[out_key] = crop
        print(f"{fname}: {n} sprites")
    print(f"tree {data.get('tree')}: {len(data['nodes'])} nodes, {len(data['classes'])} classes")
    return sprites, backgrounds


def merge_hires(sprites, tree_dir):
    """Swap in PoB's larger game textures where the same icon or frame exists (PoB names icons .dds, GGG .png)."""
    hi, _ = dds_art(tree_dir)
    swapped = 0
    for key, img in hi.items():
        k = key[:-4] + ".png" if key.endswith(".dds") else key
        if k in sprites and img.width > sprites[k].width:
            sprites[k] = img
            swapped += 1
    print(f"{swapped} of {len(sprites)} sprites swapped for PoB's full-size textures")


if EXPORT:
    sprites, backgrounds = export_art(src)
    if HIRES:
        merge_hires(sprites, newest_tree_dir(HIRES))
elif GEMS:
    sprites, backgrounds = dds_art(src, gems=True)
else:
    sprites, backgrounds = dds_art(src if os.path.exists(os.path.join(src, "tree.json")) else newest_tree_dir(src))

# Backgrounds: class/ascendancy art at 1000px, the tree backdrop at 2048px.
bg_index = {}
saved = {}  # id(image) -> file, so aliases (Classes<Name>) share one file
for key, img in backgrounds.items():
    if id(img) in saved:
        bg_index[key] = saved[id(img)]
        continue
    size = 2048 if key.startswith("BGTree") else 480 if GEMS else 1000
    img = img.resize((size, round(img.height * size / img.width)), Image.LANCZOS)
    fname = "".join(c if c.isalnum() else "-" for c in key) + ".webp"
    img.save(os.path.join(out, "bg", fname), "WEBP", quality=80, method=4)
    bg_index[key] = saved[id(backgrounds[key])] = "bg/" + fname

# Pack sprites into sheets with a simple shelf packer, tallest first.
MAX = 2048
order = sorted(sprites.items(), key=lambda kv: (-kv[1].height, kv[0]))
sheets, placed = [], {}
x = y = shelf = 0
cur = []
for key, img in order:
    w, h = img.size
    if x + w > MAX:
        x, y, shelf = 0, y + shelf, 0
    if y + h > MAX:
        sheets.append(cur)
        cur, x, y, shelf = [], 0, 0, 0
    cur.append((key, img, x, y))
    placed[key] = (len(sheets), x, y, w, h)
    x += w + 1
    shelf = max(shelf, h + 1)
sheets.append(cur)

names = []
for i, items in enumerate(sheets):
    hmax = max(py + img.height for _, img, _, py in items)
    sheet = Image.new("RGBA", (MAX, hmax))
    for _, img, px, py in items:
        sheet.paste(img, (px, py))
    fname = f"sheet-{i}.webp"
    sheet.save(os.path.join(out, fname), "WEBP", quality=88, method=6)
    names.append(fname)

json.dump({"sheets": names, "sprites": placed, "backgrounds": bg_index}, open(os.path.join(out, "art.json"), "w"), separators=(",", ":"))
print(f"{len(sprites)} sprites in {len(names)} sheets, {len(bg_index)} backgrounds -> {out}")
