import {
  nodeValues,
  type SankeyGraph,
  type SankeyLink,
  type SankeyNode,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey.utils';

// The layout of a Sankey graph: node order inside the columns (barycentre sweeps, which keep the bands from crossing needlessly), the scale that fits the tallest column in the
// box with a minimum thickness for every band and node, vertical placement (relaxed towards the nodes each one is connected to), the stacking of bands at every node (sorted by
// where they go, so neighbours do not cross) and the cubic ribbon of every band. Pure geometry: numbers in, numbers and path strings out.

export type SankeyBox = { width: number; height: number };
export type SankeyOptions = {
  /** px */ nodeWidth?: number;
  /** px between nodes of a column */ gap?: number;
  /** px: no band is thinner than this */ minBand?: number;
  /** px: no node is lower than this (room for its label) */ minNode?: number;
  /** px of room left of the first and right of the last column, for labels */ marginLeft?: number;
  marginRight?: number;
  marginTop?: number;
  marginBottom?: number;
};

export type PlacedNode = SankeyNode & { x: number; y: number; w: number; h: number; value: number };
export type PlacedLink = SankeyLink & {
  path: string;
  width: number;
  y0: number;
  y1: number;
  x0: number;
  x1: number;
};
export type SankeyLayout = { nodes: PlacedNode[]; links: PlacedLink[]; scale: number };

const DEFAULTS = {
  nodeWidth: 12,
  gap: 10,
  minBand: 1.5,
  minNode: 14,
  marginLeft: 0,
  marginRight: 0,
  marginTop: 0,
  marginBottom: 0,
};
const SWEEPS = 4;
const RELAX = 8;
const FIT_STEPS = 40;

type Column = SankeyNode[];

const columnsOf = (nodes: readonly SankeyNode[]): Column[] =>
  [0, 1, 2].map((c) => nodes.filter((n) => n.column === c).sort((a, b) => a.rank - b.rank));

/** Reorders the columns to cut crossings: each node moves to the weighted average position of the nodes it is linked to (alternating directions). Stable on ties. */
export function orderColumns(g: SankeyGraph): Column[] {
  const cols = columnsOf(g.nodes);
  const pos = new Map<string, number>();
  const refresh = () =>
    cols.forEach((c) => c.forEach((n, i) => pos.set(n.id, (i + 0.5) / c.length)));
  refresh();
  const barycentre = (n: SankeyNode, side: 'in' | 'out'): number | null => {
    let w = 0;
    let s = 0;
    for (const l of g.links) {
      const other =
        side === 'in' ? (l.target === n.id ? l.source : null) : l.source === n.id ? l.target : null;
      if (other === null) continue;
      w += l.value;
      s += l.value * (pos.get(other) ?? 0.5);
    }
    return w > 0 ? s / w : null;
  };
  const sweep = (ci: number, side: 'in' | 'out') => {
    const keyed = cols[ci].map((n, i) => ({
      n,
      i,
      b: barycentre(n, side) ?? pos.get(n.id) ?? 0.5,
    }));
    keyed.sort((a, b) => a.b - b.b || a.i - b.i);
    cols[ci] = keyed.map((k) => k.n);
    refresh();
  };
  for (let s = 0; s < SWEEPS; s++) {
    sweep(1, 'in');
    sweep(2, 'in');
    sweep(1, 'out');
    sweep(0, 'out');
  }
  return cols;
}

function thicknessSums(g: SankeyGraph, k: number, minBand: number) {
  const inn: Record<string, number> = {};
  const out: Record<string, number> = {};
  for (const l of g.links) {
    const t = Math.max(l.value * k, minBand);
    out[l.source] = (out[l.source] ?? 0) + t;
    inn[l.target] = (inn[l.target] ?? 0) + t;
  }
  return { inn, out };
}

const heightsAt = (g: SankeyGraph, k: number, o: typeof DEFAULTS): Record<string, number> => {
  const { inn, out } = thicknessSums(g, k, o.minBand);
  return Object.fromEntries(
    g.nodes.map((n) => [n.id, Math.max(inn[n.id] ?? 0, out[n.id] ?? 0, o.minNode)]),
  );
};

const tallest = (cols: Column[], h: Record<string, number>, gap: number): number =>
  Math.max(
    0,
    ...cols.map((c) => c.reduce((s, n) => s + h[n.id], 0) + Math.max(0, c.length - 1) * gap),
  );

/** The largest value to pixel scale at which every column fits `room` px. Zero (everything at its minimum) when even that does not fit. */
export function fitScale(g: SankeyGraph, cols: Column[], room: number, o: typeof DEFAULTS): number {
  const values = nodeValues(g);
  const biggest = Math.max(
    1e-9,
    ...cols.map((c) => c.reduce((s, n) => s + (values[n.id] ?? 0), 0)),
  );
  let lo = 0;
  let hi = room / biggest;
  if (tallest(cols, heightsAt(g, hi, o), o.gap) <= room) return hi;
  for (let i = 0; i < FIT_STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (tallest(cols, heightsAt(g, mid, o), o.gap) <= room) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Moves every node in a column down or up until none overlaps and all are inside [0, room]. */
function resolve(
  col: Column,
  y: Record<string, number>,
  h: Record<string, number>,
  gap: number,
  room: number,
): void {
  const sorted = [...col].sort((a, b) => y[a.id] - y[b.id]);
  let top = 0;
  for (const n of sorted) {
    y[n.id] = Math.max(y[n.id], top);
    top = y[n.id] + h[n.id] + gap;
  }
  let bottom = room;
  for (const n of [...sorted].reverse()) {
    y[n.id] = Math.min(y[n.id], bottom - h[n.id]);
    bottom = y[n.id] - gap;
  }
  let t = 0;
  for (const n of sorted) {
    y[n.id] = Math.max(y[n.id], t);
    t = y[n.id] + h[n.id] + gap;
  }
}

export function layoutSankey(
  g: SankeyGraph,
  box: SankeyBox,
  opts: SankeyOptions = {},
): SankeyLayout {
  const o = { ...DEFAULTS, ...opts };
  if (!g.nodes.length || !g.links.length) return { nodes: [], links: [], scale: 0 };
  const cols = orderColumns(g);
  const room = Math.max(40, box.height - o.marginTop - o.marginBottom);
  const squeeze = { ...o };
  // too many nodes for the room: shrink the minimums until the columns fit at all
  while (tallest(cols, heightsAt(g, 0, squeeze), squeeze.gap) > room && squeeze.minNode > 2) {
    squeeze.minNode *= 0.85;
    squeeze.minBand *= 0.85;
    squeeze.gap = Math.max(2, squeeze.gap * 0.9);
  }
  const k = fitScale(g, cols, room, squeeze);
  const h = heightsAt(g, k, squeeze);
  const y: Record<string, number> = {};
  for (const c of cols) {
    const total = c.reduce((s, n) => s + h[n.id], 0) + Math.max(0, c.length - 1) * squeeze.gap;
    let at = (room - total) / 2;
    for (const n of c) {
      y[n.id] = at;
      at += h[n.id] + squeeze.gap;
    }
  }
  const centre = (id: string) => y[id] + h[id] / 2;
  const pull = (ci: number, side: 'in' | 'out') => {
    for (const n of cols[ci]) {
      let w = 0;
      let s = 0;
      for (const l of g.links) {
        const other =
          side === 'in'
            ? l.target === n.id
              ? l.source
              : null
            : l.source === n.id
              ? l.target
              : null;
        if (other === null) continue;
        w += l.value;
        s += l.value * centre(other);
      }
      if (w > 0) y[n.id] = s / w - h[n.id] / 2;
    }
    resolve(cols[ci], y, h, squeeze.gap, room);
  };
  for (let i = 0; i < RELAX; i++) {
    pull(1, 'in');
    pull(2, 'in');
    pull(1, 'out');
    pull(0, 'out');
  }
  const innerW = Math.max(60, box.width - o.marginLeft - o.marginRight);
  const xOf = (c: number) =>
    o.marginLeft + (c === 0 ? 0 : c === 1 ? (innerW - o.nodeWidth) / 2 : innerW - o.nodeWidth);
  const values = nodeValues(g);
  const nodes: PlacedNode[] = g.nodes.map((n) => ({
    ...n,
    x: xOf(n.column),
    y: o.marginTop + y[n.id],
    w: o.nodeWidth,
    h: h[n.id],
    value: values[n.id] ?? 0,
  }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const thick = (l: SankeyLink) => Math.max(l.value * k, squeeze.minBand);
  const outPort = new Map<string, number>();
  const inPort = new Map<string, number>();
  const sumOf = (side: 'in' | 'out', id: string) =>
    g.links
      .filter((l) => (side === 'in' ? l.target : l.source) === id)
      .reduce((s, l) => s + thick(l), 0);
  for (const n of nodes) {
    outPort.set(n.id, n.y + (n.h - sumOf('out', n.id)) / 2);
    inPort.set(n.id, n.y + (n.h - sumOf('in', n.id)) / 2);
  }
  const centreOf = (id: string) => (byId.get(id)?.y ?? 0) + (byId.get(id)?.h ?? 0) / 2;
  const placed = new Map<SankeyLink, PlacedLink>();
  for (const n of nodes) {
    const outs = g.links
      .filter((l) => l.source === n.id)
      .sort((a, b) => centreOf(a.target) - centreOf(b.target) || b.value - a.value);
    for (const l of outs) {
      const t = thick(l);
      const y0 = outPort.get(n.id) ?? 0;
      outPort.set(n.id, y0 + t);
      placed.set(l, { ...l, width: t, y0, y1: 0, x0: n.x + n.w, x1: 0, path: '' });
    }
  }
  for (const n of nodes) {
    const ins = g.links
      .filter((l) => l.target === n.id)
      .sort((a, b) => centreOf(a.source) - centreOf(b.source) || b.value - a.value);
    for (const l of ins) {
      const p = placed.get(l);
      if (!p) continue;
      const y1 = inPort.get(n.id) ?? 0;
      inPort.set(n.id, y1 + p.width);
      p.y1 = y1;
      p.x1 = n.x;
      p.path = ribbonPath(p.x0, p.y0, p.x1, p.y1, p.width);
    }
  }
  return { nodes, links: [...placed.values()].filter((l) => l.path), scale: k };
}

const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();

/** A band from the right edge of a node (x0, top y0) to the left edge of another (x1, top y1): two cubic curves with horizontal tangents, `width` thick. */
export function ribbonPath(x0: number, y0: number, x1: number, y1: number, width: number): string {
  const xm = (x0 + x1) / 2;
  return `M${r1(x0)} ${r1(y0)}C${r1(xm)} ${r1(y0)} ${r1(xm)} ${r1(y1)} ${r1(x1)} ${r1(y1)}V${r1(y1 + width)}C${r1(xm)} ${r1(y1 + width)} ${r1(xm)} ${r1(y0 + width)} ${r1(x0)} ${r1(y0 + width)}Z`;
}
