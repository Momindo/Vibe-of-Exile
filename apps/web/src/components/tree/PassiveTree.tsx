import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TreeLayout, TreeNode } from "@voe/engine/worker-client";
import { artImage, loadArt, type ArtSet } from "../../data/art";
import { engine, useBuild } from "../../store";
import { NodeGrid, buildEdges, nodeSize, type Edge } from "./geometry";

let layoutPromise: Promise<TreeLayout> | null = null;
export function useTreeLayout() {
  const [layout, setLayout] = useState<TreeLayout | null>(null);
  useEffect(() => {
    layoutPromise ??= engine.treeLayout();
    layoutPromise.then(setLayout, () => (layoutPromise = null));
  }, []);
  return layout;
}

export function useArt(set: "tree" | "gems") {
  const [art, setArt] = useState<ArtSet | null | undefined>(undefined);
  useEffect(() => {
    loadArt(set).then(setArt);
  }, [set]);
  return art;
}

/** Frames PoB uses when a node has no overlay of its own. */
const DEFAULT_OVERLAY: Record<string, { alloc: string; path: string; unalloc: string }> = {
  Normal: { alloc: "PSSkillFrameActive", path: "PSSkillFrameHighlighted", unalloc: "PSSkillFrame" },
  Notable: { alloc: "NotableFrameAllocated", path: "NotableFrameCanAllocate", unalloc: "NotableFrameUnallocated" },
  Keystone: { alloc: "KeystoneFrameAllocated", path: "KeystoneFrameCanAllocate", unalloc: "KeystoneFrameUnallocated" },
  Socket: { alloc: "JewelFrameAllocated", path: "JewelFrameCanAllocate", unalloc: "JewelFrameUnallocated" },
};

const ATTRS = [
  { index: 1, label: "Str", color: "var(--color-str)" },
  { index: 2, label: "Dex", color: "var(--color-dex)" },
  { index: 3, label: "Int", color: "var(--color-int)" },
];

interface Camera {
  x: number; // tree point at the canvas centre
  y: number;
  scale: number; // CSS px per tree unit
}

/** The passive tree (mode "main") or the current ascendancy's tree (mode "ascendancy"), drawn like the game. */
export function PassiveTree({ mode }: { mode: "main" | "ascendancy" }) {
  const layout = useTreeLayout();
  const art = useArt("tree");
  const snapshot = useBuild((s) => s.snapshot);
  const apply = useBuild((s) => s.apply);
  const busy = useBuild((s) => s.busy);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, scale: 0.1 });
  const [hover, setHover] = useState<{ node: TreeNode; sx: number; sy: number } | null>(null);
  const [path, setPath] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [attr, setAttr] = useState(1);
  const [, setFrame] = useState(0);
  const redraw = useCallback(() => setFrame((f) => f + 1), []);

  const ascName = snapshot && snapshot.ascendancyName !== "None" ? snapshot.ascendancyName : null;
  const className = snapshot?.className;
  // Classes sharing a start area get their own versions of some nearby passives
  const resolve = useCallback(
    (n: TreeNode): TreeNode => {
      const v = n.variants && ((className && n.variants[className]) || (ascName && n.variants[ascName]));
      return v ? { ...n, name: v.name, stats: v.stats, icon: v.icon ?? n.icon } : n;
    },
    [className, ascName],
  );

  // Static per-layout data
  const data = useMemo(() => {
    if (!layout) return null;
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    return { byId, edges: buildEdges(layout, byId), grid: new NodeGrid(layout.nodes) };
  }, [layout]);

  const visible = useCallback(
    (n: TreeNode) => (mode === "main" ? !n.asc : n.asc === ascName),
    [mode, ascName],
  );

  const allocated = useMemo(() => new Set(snapshot?.allocatedNodes ?? []), [snapshot?.allocatedNodes]);
  const attrIcons = useMemo(() => new Map((snapshot?.attributeChoices ?? []).map((c) => [c.id, c])), [snapshot?.attributeChoices]);
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !layout) return new Set<number>();
    return new Set(
      layout.nodes
        .map(resolve)
        .filter((n) => visible(n) && (n.name.toLowerCase().includes(q) || n.stats.some((s) => s.toLowerCase().includes(q))))
        .map((n) => n.id),
    );
  }, [search, layout, visible, resolve]);

  const cls = layout?.classes.find((c) => c.id === snapshot?.classId);
  const asc = cls?.ascendancies.find((a) => a.name === ascName);

  // Centre the camera on the class start (main) or the ascendancy (ascendancy mode)
  const recentre = useCallback(() => {
    if (!data || !cls) return;
    const wrap = wrapRef.current;
    const ascNodes = mode === "ascendancy" && layout ? layout.nodes.filter((n) => n.asc === ascName) : [];
    if (ascNodes.length && wrap) {
      const xs = ascNodes.map((n) => n.x), ys = ascNodes.map((n) => n.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const scale = Math.min(0.4, Math.min(wrap.clientWidth / (x1 - x0 + 500), wrap.clientHeight / (y1 - y0 + 500)));
      cam.current = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, scale };
    } else {
      const start = data.byId.get(cls.startNodeId);
      cam.current = { x: start ? start.x : 0, y: start ? start.y - 600 : 0, scale: 0.16 };
    }
    redraw();
  }, [data, cls, mode, redraw, layout, ascName]);
  const centred = useRef<string>("");
  useEffect(() => {
    if (!data || !cls) return;
    const key = `${mode}:${cls.id}:${ascName}`;
    if (centred.current === key) return;
    centred.current = key;
    recentre();
  }, [data, cls, mode, ascName, recentre]);

  // Load images, redraw when they arrive
  useEffect(() => {
    if (!art) return;
    const urls = art.sheets.map((s) => art.base + s);
    for (const key of ["BGTree", "BGTreeActive", cls?.background?.image, asc?.background?.image]) {
      if (key && art.backgrounds[key]) urls.push(art.base + art.backgrounds[key]);
    }
    for (const u of urls) {
      const img = artImage(u);
      if (!img.complete) img.addEventListener("load", redraw, { once: true });
    }
  }, [art, cls, asc, redraw]);

  // Resize canvas to its box
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(redraw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [redraw]);

  // ---------------------------------------------------------------- drawing
  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current;
    if (!canvas || !wrap || !data || !layout) return;
    const dpr = window.devicePixelRatio || 1;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const ctx = canvas.getContext("2d")!;
    const { x: cx, y: cy, scale } = cam.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#06070a";
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (W / 2 - cx * scale), dpr * (H / 2 - cy * scale));
    const view = { x0: cx - W / 2 / scale, y0: cy - H / 2 / scale, x1: cx + W / 2 / scale, y1: cy + H / 2 / scale };
    const inView = (x: number, y: number, r: number) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;

    const drawBg = (key: string | undefined, x: number, y: number, half: number, alpha = 1, rot = 0) => {
      if (!art || !key || !art.backgrounds[key]) return;
      const img = artImage(art.base + art.backgrounds[key]);
      if (!img.complete || !img.naturalWidth) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      if (rot) ctx.rotate(rot);
      ctx.drawImage(img, -half, -half, half * 2, half * 2);
      ctx.restore();
    };
    const drawSprite = (key: string | undefined, x: number, y: number, half: number) => {
      if (!art || !key) return false;
      const s = art.sprites[key];
      if (!s) return false;
      const img = artImage(art.base + art.sheets[s[0]]);
      if (!img.complete || !img.naturalWidth) return false;
      const aspect = s[4] / s[3];
      ctx.drawImage(img, s[1], s[2], s[3], s[4], x - half, y - half * aspect, half * 2, half * 2 * aspect);
      return true;
    };

    // Backgrounds: class art in the centre ring, or the ascendancy's art
    if (mode === "main" && cls?.background) {
      const b = cls.background;
      const portrait = (asc?.background?.image) ?? b.image;
      drawBg(portrait, b.x, b.y, b.width);
      const start = data.byId.get(cls.startNodeId);
      const rot = start ? Math.PI / 2 + Math.atan2(start.y - b.y, start.x - b.x) : 0;
      drawBg("BGTreeActive", b.x, b.y, b.active?.width ?? 2000, 1, rot);
      drawBg("BGTree", b.x, b.y, b.bg?.width ?? 2000);
    } else if (mode === "ascendancy" && asc?.background) {
      drawBg(asc.background.image, asc.background.x, asc.background.y, asc.background.width);
    }

    // Connections
    const lit = (id: number) => allocated.has(id);
    const onPath = (id: number) => path.has(id);
    const lineW = Math.max(6, 2 / scale);
    for (const pass of [0, 1, 2] as const) {
      for (const e of data.edges) {
        const n1 = data.byId.get(e.a)!, n2 = data.byId.get(e.b)!;
        if (!visible(n1) || !visible(n2)) continue;
        const state = lit(e.a) && lit(e.b) ? 2 : (onPath(e.a) || lit(e.a)) && (onPath(e.b) || lit(e.b)) && (onPath(e.a) || onPath(e.b)) ? 1 : 0;
        if (state !== pass) continue;
        if (!edgeInView(e, inView)) continue;
        ctx.beginPath();
        if (e.kind === "line") {
          ctx.moveTo(e.x1, e.y1);
          ctx.lineTo(e.x2, e.y2);
        } else {
          ctx.arc(e.cx, e.cy, e.r, e.start, e.end);
        }
        if (state === 2) {
          ctx.strokeStyle = "rgba(255,196,90,.35)";
          ctx.lineWidth = lineW * 2.6;
          ctx.stroke();
          ctx.strokeStyle = "#f2c76a";
          ctx.lineWidth = lineW;
        } else if (state === 1) {
          ctx.strokeStyle = "#9fc3e8";
          ctx.lineWidth = lineW;
        } else {
          ctx.strokeStyle = "#3b352b";
          ctx.lineWidth = lineW;
        }
        ctx.stroke();
      }
    }

    // Nodes
    const detail = scale > 0.035;
    for (const n of layout.nodes) {
      if (!visible(n) || n.type === "ClassStart") continue;
      const { icon, frame } = nodeSize(n);
      if (!inView(n.x, n.y, frame)) continue;
      const isAlloc = allocated.has(n.id);
      const state = isAlloc || hover?.node.id === n.id ? "alloc" : path.has(n.id) ? "path" : "unalloc";
      if (!detail) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, frame * 0.7, 0, Math.PI * 2);
        ctx.fillStyle = isAlloc ? "#f2c76a" : n.type === "Keystone" || n.type === "Notable" ? "#6b6150" : "#3d3a34";
        ctx.fill();
      } else {
        if (n.type === "AscendClassStart") {
          drawSprite("AscendancyMiddle", n.x, n.y, frame);
        } else {
          const iconKey = (isAlloc && attrIcons.get(n.id)?.icon) || resolve(n).icon;
          if (icon) {
            const ok = drawSprite(state === "unalloc" ? `disabled:${iconKey}` : iconKey, n.x, n.y, icon) || drawSprite(iconKey, n.x, n.y, icon);
            if (!ok) {
              ctx.beginPath();
              ctx.arc(n.x, n.y, icon, 0, Math.PI * 2);
              ctx.fillStyle = isAlloc ? "#8a6a2a" : "#22201c";
              ctx.fill();
            }
          }
          const ov = n.overlay ?? DEFAULT_OVERLAY[n.socket ? "Socket" : n.type];
          if (ov && !drawSprite(ov[state], n.x, n.y, frame)) {
            ctx.beginPath();
            ctx.arc(n.x, n.y, frame * 0.9, 0, Math.PI * 2);
            ctx.strokeStyle = isAlloc ? "#f2c76a" : state === "path" ? "#9fc3e8" : "#5a5245";
            ctx.lineWidth = frame * 0.15;
            ctx.stroke();
          }
        }
      }
      if (matches.has(n.id)) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, frame * 1.25, 0, Math.PI * 2);
        ctx.strokeStyle = "#ff5a47";
        ctx.lineWidth = Math.max(8, 3 / scale);
        ctx.stroke();
      }
    }
  });

  // ---------------------------------------------------------------- interaction
  const toTree = (sx: number, sy: number) => {
    const wrap = wrapRef.current!;
    const { x, y, scale } = cam.current;
    return { x: x + (sx - wrap.clientWidth / 2) / scale, y: y + (sy - wrap.clientHeight / 2) / scale };
  };
  const drag = useRef<{ sx: number; sy: number; cx: number; cy: number; moved: boolean } | null>(null);
  const pathReq = useRef(0);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { sx: e.clientX, sy: e.clientY, cx: cam.current.x, cy: cam.current.y, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (d.moved || Math.hypot(dx, dy) > 4) {
        d.moved = true;
        cam.current.x = d.cx - dx / cam.current.scale;
        cam.current.y = d.cy - dy / cam.current.scale;
        setHover(null);
        redraw();
        return;
      }
    }
    if (!data) return;
    const p = toTree(sx, sy);
    const n = data.grid.hit(p.x, p.y, (n) => visible(n) && n.type !== "ClassStart");
    if (n?.id !== hover?.node.id) {
      setHover(n ? { node: n, sx, sy } : null);
      setPath(new Set());
      if (n && n.type !== "AscendClassStart") {
        const req = ++pathReq.current;
        engine.nodePath(n.id).then((ids) => req === pathReq.current && setPath(new Set(ids)));
      }
    } else if (n) {
      setHover({ node: n, sx, sy });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || !hover || busy) return;
    const n = hover.node;
    if (n.type === "AscendClassStart") return;
    if (allocated.has(n.id)) apply(() => engine.deallocNode(n.id));
    else apply(() => engine.allocNode(n.id, attr));
    setPath(new Set());
    e.preventDefault();
  };
  const onContextMenu = (e: React.MouseEvent) => {
    const n = hover?.node;
    if (n?.options && allocated.has(n.id)) {
      e.preventDefault();
      const cur = attrIcons.get(n.id)?.name;
      const idx = n.options.findIndex((o) => o.name === cur);
      apply(() => engine.setAttributeNode(n.id, ((idx + 1) % n.options!.length) + 1));
    }
  };
  // Wheel zoom around the cursor (non-passive listener so we can preventDefault)
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = wrap.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const before = toTree(sx, sy);
      const c = cam.current;
      c.scale = Math.min(1.2, Math.max(0.02, c.scale * Math.exp(-e.deltaY * 0.0015)));
      const after = toTree(sx, sy);
      c.x += before.x - after.x;
      c.y += before.y - after.y;
      redraw();
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", onWheel);
  });

  const zoom = (f: number) => {
    cam.current.scale = Math.min(1.2, Math.max(0.02, cam.current.scale * f));
    redraw();
  };

  if (!snapshot) return null;
  const pts = snapshot.points;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex flex-none flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-875 px-2.5 py-1.5">
        {mode === "main" ? (
          <span className="font-display text-sm font-bold tracking-[.06em] text-gold-300">{pts?.used ?? 0} points</span>
        ) : (
          <span className="font-display text-sm font-bold tracking-[.06em] text-gold-300">
            {pts?.ascendancy ?? 0} / {pts?.ascendancyMax ?? 8} ascendancy points
          </span>
        )}
        <span className="h-4 w-px bg-ink-600" />
        {mode === "main" && (
          <div className="flex items-center gap-1" role="group" aria-label="Attribute for attribute passives">
            <span className="text-xs text-ink-400">Attribute nodes give</span>
            {ATTRS.map((a) => (
              <button key={a.index} className="chip h-6 px-2" aria-pressed={attr === a.index} onClick={() => setAttr(a.index)}>
                <span style={{ color: a.color }}>+5 {a.label}</span>
              </button>
            ))}
          </div>
        )}
        <span className="flex-1" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search passives" aria-label="Search passives" className="field h-7 w-56" />
        {search && <span className="text-xs text-ink-400">{matches.size} found</span>}
        <button className="btn min-h-7 px-2" onClick={() => zoom(1.25)} aria-label="Zoom in">+</button>
        <button className="btn min-h-7 px-2" onClick={() => zoom(0.8)} aria-label="Zoom out">−</button>
        <button className="btn min-h-7" onClick={recentre}>Recentre</button>
      </div>
      <div
        ref={wrapRef}
        className={`relative min-h-0 flex-1 overflow-hidden ${hover ? "cursor-pointer" : "cursor-grab"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => (setHover(null), setPath(new Set()))}
        onContextMenu={onContextMenu}
      >
        <canvas ref={canvasRef} className="absolute inset-0 size-full" aria-label={mode === "main" ? "Passive skill tree" : "Ascendancy tree"} />
        {(!layout || art === undefined) && <div className="absolute inset-0 flex items-center justify-center text-ink-400">Loading the passive tree…</div>}
        {hover && <NodeTooltip node={resolve(hover.node)} x={hover.sx} y={hover.sy} width={wrapRef.current?.clientWidth ?? 1000} allocated={allocated.has(hover.node.id)} pathLength={path.size} choice={attrIcons.get(hover.node.id)?.name} />}
      </div>
      <div className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-ink-400">
        Drag to pan, scroll to zoom. Click to allocate, click again to remove{mode === "main" ? ". Right-click an attribute node to switch it" : ""}.
      </div>
    </div>
  );
}

function edgeInView(e: Edge, inView: (x: number, y: number, r: number) => boolean) {
  if (e.kind === "line") return inView((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2, Math.hypot(e.x2 - e.x1, e.y2 - e.y1) / 2 + 10);
  return inView(e.cx, e.cy, e.r + 10);
}

const HEADER: Record<string, string> = {
  Keystone: "border-[#b38a3f] bg-[linear-gradient(#3a2c12,#1d160a)] text-[#f0d79a]",
  Notable: "border-[#8a7444] bg-[linear-gradient(#2a2416,#15120b)] text-[#e8d3a0]",
  Socket: "border-[#5a6a8a] bg-[linear-gradient(#1c2232,#10131c)] text-[#c7d6f5]",
};

function NodeTooltip({ node, x, y, width, allocated, pathLength, choice }: { node: TreeNode; x: number; y: number; width: number; allocated: boolean; pathLength: number; choice?: string }) {
  const kind = node.asc ? (node.type === "Notable" ? "Ascendancy notable" : "Ascendancy passive") : node.type === "Normal" ? "Passive" : node.type === "Socket" ? "Jewel socket" : node.type;
  const stats = node.options && choice ? node.options.find((o) => o.name === choice) && [`+5 to ${choice}`] : node.stats;
  return (
    <div
      className="pointer-events-none absolute z-10 w-[340px] overflow-hidden rounded border border-[#4a4234] bg-[#0b0a08]/95 text-center shadow-2xl"
      style={{ left: x + 18 + 340 > width ? x - 358 : x + 18, top: y + 14 }}
    >
      <div className={`border-b px-3 py-1.5 ${HEADER[node.type] ?? "border-[#4a4234] bg-[linear-gradient(#1f1c16,#12100c)] text-[#d9cdb2]"}`}>
        <div className="font-display text-[17px] font-bold leading-tight">{node.name}</div>
        <div className="text-[11px] uppercase tracking-[.1em] opacity-70">{kind}</div>
      </div>
      <div className="flex flex-col gap-0.5 px-3 py-2 text-[13px] leading-snug text-[#8fb0ff]">
        {(stats ?? []).map((s, i) => <div key={i}>{s}</div>)}
        {node.options && !allocated && <div className="text-ink-300">Gives +5 to the attribute you pick in the toolbar</div>}
        {node.flavour?.map((f, i) => <div key={`f${i}`} className="italic text-[#af6025]">{f}</div>)}
      </div>
      <div className="border-t border-[#2a261e] px-3 py-1 text-[11.5px] text-ink-400">
        {node.type === "AscendClassStart"
          ? "Ascendancy start"
          : allocated
            ? `Click to remove${pathLength > 1 ? ` (and ${pathLength - 1} that depend on it)` : ""}`
            : pathLength
              ? `Click to allocate: ${pathLength} point${pathLength > 1 ? "s" : ""}`
              : "Not connected to your tree"}
      </div>
    </div>
  );
}
