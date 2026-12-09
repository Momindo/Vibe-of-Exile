// Tree geometry: node sizes and connection shapes, following Path of Building's PassiveTree.lua.
import type { TreeLayout, TreeNode } from "@voe/engine/worker-client";

/** Half-sizes in tree units (PoB GetNodeTargetSize): icon and frame. */
export function nodeSize(n: TreeNode): { icon: number; frame: number } {
  if (n.type === "AscendClassStart") return { icon: 0, frame: 50 };
  if (n.type === "Socket" || n.socket) return { icon: 0, frame: 80 };
  if (n.asc) return n.type === "Normal" ? { icon: 37, frame: 80 } : { icon: 54, frame: 100 };
  if (n.type === "Keystone") return { icon: 82, frame: 120 };
  if (n.type === "Notable") return { icon: 54, frame: 80 };
  return { icon: 37, frame: 54 };
}

export type Edge =
  | { a: number; b: number; kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { a: number; b: number; kind: "arc"; cx: number; cy: number; r: number; start: number; end: number };

/** Build the drawable connections once per layout. Skips links PoB doesn't draw. */
export function buildEdges(layout: TreeLayout, byId: Map<number, TreeNode>): Edge[] {
  const edges: Edge[] = [];
  const seen = new Set<string>();
  const groups = new Map(layout.groups.map((g) => [g.id, g]));
  const radii = layout.orbitRadii;
  for (const n1 of layout.nodes) {
    for (const [otherId, orbit] of n1.links) {
      const n2 = byId.get(otherId);
      if (!n2 || n2.id === n1.id) continue;
      const key = n1.id < n2.id ? `${n1.id}-${n2.id}` : `${n2.id}-${n1.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if ((n1.asc ?? "") !== (n2.asc ?? "")) continue;
      if (n1.type === "ClassStart" || n2.type === "ClassStart") continue;
      const a = n1.id, b = n2.id;
      const dx = n2.x - n1.x, dy = n2.y - n1.y;
      const dist = Math.hypot(dx, dy);
      if (orbit !== 0 && radii[Math.abs(orbit)]) {
        const r = radii[Math.abs(orbit)];
        if (dist < r * 2) {
          const perp = Math.sqrt(r * r - (dist * dist) / 4) * (orbit > 0 ? 1 : -1);
          const cx = n1.x + dx / 2 + perp * (dy / dist);
          const cy = n1.y + dy / 2 - perp * (dx / dist);
          edges.push(arcEdge(a, b, cx, cy, r, Math.atan2(n1.y - cy, n1.x - cx), Math.atan2(n2.y - cy, n2.x - cx)));
          continue;
        }
      } else if (orbit === 0 && n1.group === n2.group && n1.orbit === n2.orbit && n1.orbit > 0) {
        const g = groups.get(n1.group);
        if (g) {
          const r = radii[n1.orbit];
          edges.push(arcEdge(a, b, g.x, g.y, r, Math.atan2(n1.y - g.y, n1.x - g.x), Math.atan2(n2.y - g.y, n2.x - g.x)));
          continue;
        }
      }
      edges.push({ a, b, kind: "line", x1: n1.x, y1: n1.y, x2: n2.x, y2: n2.y });
    }
  }
  return edges;
}

/** Arc between two angles on a circle, always the short way round. */
function arcEdge(a: number, b: number, cx: number, cy: number, r: number, t1: number, t2: number): Edge {
  let start = t1, end = t2;
  let sweep = end - start;
  while (sweep > Math.PI) sweep -= Math.PI * 2;
  while (sweep < -Math.PI) sweep += Math.PI * 2;
  if (sweep < 0) {
    start = t2;
    sweep = -sweep;
  }
  end = start + sweep;
  return { a, b, kind: "arc", cx, cy, r, start, end };
}

/** Uniform grid for fast hover hit-testing. */
export class NodeGrid {
  private cells = new Map<string, TreeNode[]>();
  private size: number;
  constructor(nodes: TreeNode[], size = 400) {
    this.size = size;
    for (const n of nodes) {
      const k = this.key(n.x, n.y);
      const list = this.cells.get(k);
      list ? list.push(n) : this.cells.set(k, [n]);
    }
  }
  private key(x: number, y: number) {
    return `${Math.floor(x / this.size)},${Math.floor(y / this.size)}`;
  }
  /** nearest node whose frame contains the point */
  hit(x: number, y: number, filter: (n: TreeNode) => boolean): TreeNode | null {
    let best: TreeNode | null = null;
    let bestD = Infinity;
    const cx = Math.floor(x / this.size), cy = Math.floor(y / this.size);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const n of this.cells.get(`${cx + i},${cy + j}`) ?? []) {
          if (!filter(n)) continue;
          const d = Math.hypot(n.x - x, n.y - y);
          const r = Math.max(nodeSize(n).frame, 40);
          if (d <= r && d < bestD) {
            best = n;
            bestD = d;
          }
        }
      }
    }
    return best;
  }
}
