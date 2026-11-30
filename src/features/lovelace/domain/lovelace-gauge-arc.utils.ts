import { niceTicks } from '@/features/lovelace/domain/lovelace-chart-math.utils';

// The geometry of gauges: where a value sits between min and max, arcs on a circle, ticks, needle and ring radii. Angles are degrees, 0 is straight up, clockwise. Pure.

const MAX_MAJOR = 20;
const MAX_MINOR = 9;
const round = (n: number): number => Math.round(n * 100) / 100;

/** 0..1 of `v` between `min` and `max`. NaN gives 0; an empty range (min >= max) is 0 below it and 1 from it. */
export function fractionOf(v: number, min: number, max: number): number {
  if (!Number.isFinite(v) || !Number.isFinite(min) || !Number.isFinite(max)) return 0;
  if (max <= min) return v >= max ? 1 : 0;
  return Math.min(1, Math.max(0, (v - min) / (max - min)));
}

export type Pt = { x: number; y: number };

export function polar(cx: number, cy: number, r: number, deg: number): Pt {
  const a = (deg * Math.PI) / 180;
  return { x: round(cx + r * Math.sin(a)), y: round(cy - r * Math.cos(a)) };
}

/** An SVG arc path on a circle from `a0` to `a1` degrees, clockwise. A full circle is drawn as two halves; an empty arc gives ''. */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const sweep = a1 - a0;
  if (!(r > 0) || !Number.isFinite(sweep) || Math.abs(sweep) < 0.01) return '';
  if (Math.abs(sweep) >= 359.99) {
    const mid = polar(cx, cy, r, a0 + 180);
    const s = polar(cx, cy, r, a0);
    return `M${s.x} ${s.y}A${r} ${r} 0 1 1 ${mid.x} ${mid.y}A${r} ${r} 0 1 1 ${s.x} ${s.y}`;
  }
  const s = polar(cx, cy, r, a0);
  const e = polar(cx, cy, r, a1);
  return `M${s.x} ${s.y}A${r} ${r} 0 ${Math.abs(sweep) > 180 ? 1 : 0} ${sweep > 0 ? 1 : 0} ${e.x} ${e.y}`;
}

export type ArcShape = { start: number; sweep: number };
export const ARC_SHAPES = {
  radial: { start: -135, sweep: 270 },
  speedometer: { start: -90, sweep: 180 },
  half: { start: -90, sweep: 180 },
} as const satisfies Record<string, ArcShape>;
export type ArcShapeName = keyof typeof ARC_SHAPES;

/** The angle of a fraction on a shape. */
export const angleAt = (fraction: number, shape: ArcShape): number =>
  shape.start + Math.min(1, Math.max(0, fraction)) * shape.sweep;

export type Tick = { value: number; fraction: number; major: boolean };

/** Ticks between min and max: round numbers as major ticks (about `majorCount`), `minorPerMajor` small ticks between them. Empty for an empty range. */
export function gaugeTicks(min: number, max: number, majorCount = 5, minorPerMajor = 4): Tick[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || !(max > min)) return [];
  const majors = niceTicks(min, max, Math.min(MAX_MAJOR, Math.max(1, majorCount)));
  const minor = Math.min(MAX_MINOR, Math.max(0, Math.floor(minorPerMajor)));
  const at = (value: number, major: boolean): Tick => ({
    value,
    fraction: fractionOf(value, min, max),
    major,
  });
  if (majors.length < 2 || minor === 0) return majors.map((v) => at(v, true));
  const step = (majors[1] - majors[0]) / (minor + 1);
  const first = Math.ceil((min - majors[0]) / step - 1e-9);
  const last = Math.floor((max - majors[0]) / step + 1e-9);
  const out: Tick[] = [];
  for (let i = first; i <= last; i++)
    out.push(
      at(+(majors[0] + i * step).toFixed(10), ((i % (minor + 1)) + minor + 1) % (minor + 1) === 0),
    );
  return out;
}

/** The two end points of a tick: from radius `r` inwards (`len` long) at an angle. */
export function tickSegment(
  cx: number,
  cy: number,
  r: number,
  len: number,
  deg: number,
): { x1: number; y1: number; x2: number; y2: number } {
  const a = polar(cx, cy, r, deg);
  const b = polar(cx, cy, r - len, deg);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

/** A needle pointing straight up from the hub at (cx, cy): a tapered blade `length` long, `width` wide at the hub, with a `tail` behind it. Rotate it with CSS. */
export function needlePath(
  cx: number,
  cy: number,
  length: number,
  width: number,
  tail = 0,
): string {
  const w = Math.max(0.5, width) / 2;
  return `M${round(cx - w)} ${round(cy + tail)}L${cx} ${round(cy - Math.max(1, length))}L${round(cx + w)} ${round(cy + tail)}Z`;
}

/** Radii of `count` concentric rings, the first outermost, each `thickness` thick with `gap` between. Rings that would reach the centre are dropped. */
export function ringRadii(count: number, outer: number, thickness: number, gap: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.max(0, Math.floor(count)); i++) {
    const r = outer - i * (thickness + gap);
    if (r - thickness / 2 <= 0) break;
    out.push(round(r));
  }
  return out;
}

/** Circumference-free dash for an arc drawn with `pathLength="100"`: the offset that shows `fraction` of the path. */
export const dashOffset = (fraction: number): number =>
  round(100 - Math.min(1, Math.max(0, fraction)) * 100);
