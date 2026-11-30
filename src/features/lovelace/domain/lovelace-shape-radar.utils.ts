import { linePath, type Pt } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { polar, TAU } from '@/features/lovelace/domain/lovelace-shape-pie.utils';

// The geometry of a radar (spider) chart: axis angles, a value's distance along its axis, series polygons, rings and label spots. Pure.

export const MIN_AXES = 3;
export const MAX_AXES = 12;

/** The angle (radians, 0 at the top, clockwise) of axis `i` of `n`, after `start` radians. */
export const axisAngle = (i: number, n: number, start = 0): number =>
  start + (TAU * i) / Math.max(1, n);

/** Where a value sits between `min` and `max` as 0..1 (clamped); an empty or backwards scale reads as 0, a missing value as 0. */
export function axisFraction(value: number | null | undefined, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !(max > min)) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

export type AxisScale = { min: number; max: number };

/** The scale of every axis: its own (`min`/`max` of the axis), else the common one. With no common max given the largest value of any series on any axis, rounded up to a round number. */
export function axisScales(
  axes: readonly { min?: number; max?: number }[],
  series: readonly (readonly (number | null)[])[],
  common: { min?: number; max?: number; perAxis?: boolean } = {},
): AxisScale[] {
  const finite = (v: number | null | undefined): v is number =>
    typeof v === 'number' && Number.isFinite(v);
  const all = series.flatMap((s) => s.filter(finite));
  const lo = common.min ?? Math.min(0, ...all);
  const hiRaw = common.max ?? (all.length ? Math.max(...all) : 1);
  const hi = common.max ?? niceCeil(hiRaw > lo ? hiRaw : lo + 1);
  return axes.map((a, i) => {
    const own =
      common.perAxis && common.max === undefined
        ? Math.max(...series.map((s) => s[i]).filter(finite))
        : undefined;
    const min = a.min ?? lo;
    const max =
      a.max ?? (own !== undefined && Number.isFinite(own) && own > min ? niceCeil(own) : hi);
    return max > min ? { min, max } : { min, max: min + 1 };
  });
}

const NICE_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** Round up to a round number (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten): `83` -> `100`, `2010` -> `2500`, `1.3` -> `1.5`. */
export function niceCeil(v: number): number {
  if (!(v > 0) || !Number.isFinite(v)) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  return +((NICE_STEPS.find((s) => n <= s + 1e-9) ?? 10) * mag).toPrecision(12);
}

/** The points of one series: a value per axis, the distance from the centre `radius * fraction`. A missing value sits at the centre. */
export function radarPoints(
  values: readonly (number | null)[],
  scales: readonly AxisScale[],
  cx: number,
  cy: number,
  radius: number,
  start = 0,
): Pt[] {
  return values.map((v, i) =>
    polar(
      cx,
      cy,
      radius * axisFraction(v, scales[i].min, scales[i].max),
      axisAngle(i, values.length, start),
    ),
  );
}

/** A closed straight polygon path through points, or a smooth closed curve (a Catmull-Rom spline) when `smooth`. */
export function polygonPath(p: readonly Pt[], smooth = false): string {
  if (p.length < 3) return '';
  const f = (n: number) => Math.round(n * 100) / 100;
  if (!smooth) return `${linePath(p)}Z`;
  const n = p.length;
  let d = `M${f(p[0].x)} ${f(p[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n];
    const p1 = p[i];
    const p2 = p[(i + 1) % n];
    const p3 = p[(i + 2) % n];
    d += `C${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return `${d}Z`;
}

/** The ring at `level` (0..1 of the radius): a polygon through every axis, or a circle. */
export function ringPath(
  level: number,
  n: number,
  cx: number,
  cy: number,
  radius: number,
  shape: 'polygon' | 'circle',
  start = 0,
): string {
  const r = radius * level;
  if (shape === 'circle') {
    const f = (v: number) => Math.round(v * 100) / 100;
    return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  }
  return polygonPath(Array.from({ length: n }, (_, i) => polar(cx, cy, r, axisAngle(i, n, start))));
}

/** The levels of the rings (`count` of them, the last at 1). */
export function ringLevels(count: number): number[] {
  const n = Math.max(0, Math.min(10, Math.floor(count)));
  return Array.from({ length: n }, (_, i) => (i + 1) / n);
}

/** Where the label of axis `i` goes: just outside the outer ring, with the anchor that keeps it clear of the chart. */
export function labelSpot(
  i: number,
  n: number,
  cx: number,
  cy: number,
  radius: number,
  gap: number,
  start = 0,
): { x: number; y: number; anchor: 'start' | 'end' | 'middle' } {
  const a = axisAngle(i, n, start);
  const p = polar(cx, cy, radius + gap, a);
  const s = Math.sin(a);
  return { x: p.x, y: p.y, anchor: s > 0.25 ? 'start' : s < -0.25 ? 'end' : 'middle' };
}
