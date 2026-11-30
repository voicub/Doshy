import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// The geometry of the energy flow diagram: where each node sits for a width and a set of nodes, and the curves that join them (path text, length, the middle point and its
// direction for static arrows). Pure: numbers in, numbers and path text out.

export type Pt = { x: number; y: number };

export type DiagramInput = {
  width: number;
  /** extra height to use when the card is taller than the layout needs */ minHeight?: number;
  hasSolar: boolean;
  hasGrid: boolean;
  hasBattery: boolean;
  /** how many consumer nodes (EV, heat pump, water heater, devices) */ consumers: number;
};

export type DiagramLayout = {
  width: number;
  height: number;
  /** node disc radius */ r: number;
  /** radius of the consumer discs (smaller when there are many) */ cr: number;
  solar: Pt;
  grid: Pt;
  battery: Pt;
  home: Pt;
  consumers: Pt[];
  /** the row (0 first) each consumer sits in */ consumerRows: number[];
};

export const NODE_LABEL_H = 20;
const PAD_X = 10;
const PAD_Y = 8;
const MAX_STAGE_W = 880;
const MAX_STRETCH = 1.4;
const MANY_CONSUMERS = 5;

/** Node radius from the width: big on a roomy card, never below what fits the icon and the value. */
export const nodeRadius = (width: number, columns = 3): number =>
  clamp(width / (columns * 2.5), 27, 46);

/** HA energy card style: solar on top, grid | home | battery in the middle, consumers in rows below (as many per row as fit). */
export function diagramLayout(i: DiagramInput): DiagramLayout {
  const width = Math.max(200, i.width);
  const stageW = Math.min(width, MAX_STAGE_W);
  const x0 = (width - stageW) / 2;
  const r = nodeRadius(stageW);
  const cr = i.consumers > MANY_CONSUMERS ? Math.max(24, r * 0.78) : r;
  const cell = 2 * cr + 12;
  const perRow = Math.max(1, Math.floor((stageW - 2 * PAD_X) / cell));
  const rows = i.consumers ? Math.ceil(i.consumers / perRow) : 0;
  const gap = Math.max(26, r * 0.95);
  const consumerGap = Math.max(20, cr * 0.7);
  // line heights top to bottom: solar, the main row, then the consumer rows; the gap above each line
  const heights = [
    ...(i.hasSolar ? [2 * r + NODE_LABEL_H] : []),
    2 * r + NODE_LABEL_H,
    ...Array.from({ length: rows }, () => 2 * cr + NODE_LABEL_H),
  ];
  const gaps = heights.map((_, k) => (k === 0 ? 0 : k > (i.hasSolar ? 1 : 0) ? consumerGap : gap));
  const natural = 2 * PAD_Y + heights.reduce((a, h) => a + h, 0) + gaps.reduce((a, g) => a + g, 0);
  const height = Math.max(natural, Math.min(i.minHeight ?? 0, natural * MAX_STRETCH));
  const extra = (height - natural) / Math.max(1, heights.length - 1);
  const centers: number[] = [];
  let y = PAD_Y;
  heights.forEach((h, k) => {
    y += k === 0 ? 0 : gaps[k] + extra;
    centers.push(y + (h - NODE_LABEL_H) / 2);
    y += h;
  });
  const cx = x0 + stageW / 2;
  const left = x0 + PAD_X + r + 2;
  const right = x0 + stageW - PAD_X - r - 2;
  const solarY = centers[0];
  const midY = centers[i.hasSolar ? 1 : 0];
  const firstConsumer = i.hasSolar ? 2 : 1;
  const consumers: Pt[] = [];
  const consumerRows: number[] = [];
  for (let row = 0; row < rows; row++) {
    const inRow = Math.min(perRow, i.consumers - row * perRow);
    const span = (stageW - 2 * PAD_X) / inRow;
    for (let c = 0; c < inRow; c++) {
      consumers.push({ x: x0 + PAD_X + span * (c + 0.5), y: centers[firstConsumer + row] });
      consumerRows.push(row);
    }
  }
  return {
    width,
    height,
    r,
    cr,
    solar: { x: cx, y: solarY },
    grid: { x: left, y: midY },
    battery: { x: right, y: midY },
    home: { x: cx, y: midY },
    consumers,
    consumerRows,
  };
}

export type Curve = {
  d: string;
  length: number;
  mid: Pt;
  /** direction at the middle, radians */ angle: number;
  at(t: number): Pt;
};

const f = (n: number): string => (Math.round(n * 10) / 10).toString();
const cubic = (p: readonly Pt[], t: number): Pt => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p[0].x + b * p[1].x + c * p[2].x + d * p[3].x,
    y: a * p[0].y + b * p[1].y + c * p[2].y + d * p[3].y,
  };
};

const SAMPLES = 24;

/**
 * A curve from node `a` to node `b`, shortened so it starts and ends at the discs (radius `ra`, `rb`, plus a gap). `bend` is the sideways pull as a fraction of the distance
 * (0 straight); a positive value bows to the right hand of the direction of travel as seen on screen (going right, it bows down). Arrows and particles follow the direction a to b.
 */
export function curveBetween(a: Pt, b: Pt, ra: number, rb: number, bend: number, gap = 3): Curve {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const s: Pt = { x: a.x + ux * (ra + gap), y: a.y + uy * (ra + gap) };
  const e: Pt = { x: b.x - ux * (rb + gap), y: b.y - uy * (rb + gap) };
  const chord = Math.hypot(e.x - s.x, e.y - s.y) || 1;
  const nx = -uy;
  const ny = ux;
  const pull = bend * chord * 0.55;
  const p = [
    s,
    { x: s.x + (e.x - s.x) / 3 + nx * pull, y: s.y + (e.y - s.y) / 3 + ny * pull },
    { x: s.x + (2 * (e.x - s.x)) / 3 + nx * pull, y: s.y + (2 * (e.y - s.y)) / 3 + ny * pull },
    e,
  ];
  let length = 0;
  let prev = p[0];
  for (let k = 1; k <= SAMPLES; k++) {
    const q = cubic(p, k / SAMPLES);
    length += Math.hypot(q.x - prev.x, q.y - prev.y);
    prev = q;
  }
  const m = cubic(p, 0.5);
  const m2 = cubic(p, 0.52);
  const m1 = cubic(p, 0.48);
  return {
    d: `M${f(p[0].x)} ${f(p[0].y)}C${f(p[1].x)} ${f(p[1].y)} ${f(p[2].x)} ${f(p[2].y)} ${f(p[3].x)} ${f(p[3].y)}`,
    length,
    mid: m,
    angle: Math.atan2(m2.y - m1.y, m2.x - m1.x),
    at: (t) => cubic(p, clamp(t, 0, 1)),
  };
}

/** A path through points with rounded corners (a bus line: down from the home, along, down to a consumer). Length, middle and direction come from the straight segments. */
export function elbowBetween(points: readonly Pt[], radius = 10): Curve {
  const seg = points
    .slice(1)
    .map((p, i) => ({ a: points[i], b: p, len: Math.hypot(p.x - points[i].x, p.y - points[i].y) }));
  const length = seg.reduce((acc, s) => acc + s.len, 0) || 1;
  const at = (t: number): Pt => {
    let left = clamp(t, 0, 1) * length;
    for (const s of seg) {
      if (left <= s.len || s === seg[seg.length - 1]) {
        const k = s.len === 0 ? 0 : Math.min(1, left / s.len);
        return { x: s.a.x + (s.b.x - s.a.x) * k, y: s.a.y + (s.b.y - s.a.y) * k };
      }
      left -= s.len;
    }
    return points[0];
  };
  let d = `M${f(points[0].x)} ${f(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const p = points[i];
    const b = points[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y) || 1;
    const lb = Math.hypot(b.x - p.x, b.y - p.y) || 1;
    const rr = Math.min(radius, la / 2, lb / 2);
    d += `L${f(p.x + ((a.x - p.x) / la) * rr)} ${f(p.y + ((a.y - p.y) / la) * rr)}Q${f(p.x)} ${f(p.y)} ${f(p.x + ((b.x - p.x) / lb) * rr)} ${f(p.y + ((b.y - p.y) / lb) * rr)}`;
  }
  const last = points[points.length - 1];
  d += `L${f(last.x)} ${f(last.y)}`;
  const m1 = at(0.48);
  const m2 = at(0.52);
  return { d, length, mid: at(0.5), angle: Math.atan2(m2.y - m1.y, m2.x - m1.x), at };
}
