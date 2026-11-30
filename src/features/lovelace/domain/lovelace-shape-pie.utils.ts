// The geometry of pie, donut, half donut, rose and sunburst charts: sorting, the "other" bucket, slice angles, arc paths, rose radii, the two ring sunburst layout and label
// positions. Angles are radians, 0 at the top, clockwise. Pure: numbers in, numbers and path strings out.

export const TAU = Math.PI * 2;
const EPS = 1e-4;
const r2 = (n: number): string => (Math.round(n * 100) / 100).toString();

export type SortOrder = 'desc' | 'asc' | 'none';

/** A sorted copy (a stable sort: equal values keep their order); `none` keeps the order given. */
export function sortItems<T extends { value: number }>(items: readonly T[], order: SortOrder): T[] {
  const out = items.slice();
  if (order === 'none') return out;
  return out.sort((a, b) => (order === 'desc' ? b.value - a.value : a.value - b.value));
}

/** A value that can be drawn: finite and positive. */
export const drawable = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Which items stay and which go into one "other" bucket: the ones beyond the `top` largest and the ones under `minPercent` of the total. One lone item is never merged (an "other"
 * made of a single slice only hides its name). Items keep their given order in both lists.
 */
export function mergeOther<T extends { value: number }>(
  items: readonly T[],
  opts: { minPercent?: number; top?: number },
): { kept: T[]; merged: T[] } {
  const total = items.reduce((s, i) => s + (drawable(i.value) ? i.value : 0), 0);
  const ranked = items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => b.it.value - a.it.value || a.i - b.i);
  const top = opts.top && opts.top > 0 ? Math.floor(opts.top) : Infinity;
  const small = opts.minPercent && opts.minPercent > 0 ? (opts.minPercent / 100) * total : 0;
  const goes = new Set<number>();
  ranked.forEach(({ it, i }, rank) => {
    if (!drawable(it.value)) return;
    if (rank >= top || (small > 0 && it.value < small)) goes.add(i);
  });
  if (goes.size < 2) return { kept: items.slice(), merged: [] };
  return {
    kept: items.filter((_, i) => !goes.has(i)),
    merged: items.filter((_, i) => goes.has(i)),
  };
}

export type SliceAngle = { a0: number; a1: number; mid: number; frac: number; value: number };

/**
 * The angles of slices over `sweep` radians from `start`. `gap` is the space between slices in radians (halved on each side, never more than a third of a slice). Values that are not
 * positive numbers get a zero width slice; no positive value at all gives an empty list.
 */
export function layoutSlices(
  values: readonly number[],
  opts: { start?: number; sweep?: number; gap?: number } = {},
): SliceAngle[] {
  const start = opts.start ?? 0;
  const sweep = Math.min(TAU, Math.max(0, opts.sweep ?? TAU));
  const clean = values.map((v) => (drawable(v) ? v : 0));
  const total = clean.reduce((s, v) => s + v, 0);
  if (!(total > 0)) return [];
  let at = start;
  const lone = clean.filter((v) => v > 0).length < 2;
  return clean.map((v) => {
    const frac = v / total;
    const span = frac * sweep;
    const a0 = at;
    at += span;
    const pad = lone || span === 0 ? 0 : Math.min((opts.gap ?? 0) / 2, span / 3);
    return { a0: a0 + pad, a1: at - pad, mid: a0 + span / 2, frac, value: v };
  });
}

export const polar = (cx: number, cy: number, r: number, a: number): { x: number; y: number } => ({
  x: cx + r * Math.sin(a),
  y: cy - r * Math.cos(a),
});

const pt = (cx: number, cy: number, r: number, a: number): string => {
  const p = polar(cx, cy, r, a);
  return `${r2(p.x)} ${r2(p.y)}`;
};

/**
 * The path of a ring sector between radii `r0` (0: a pie wedge) and `r1`. `corner` insets the shape by that many px on every side: draw it with a stroke of the same colour
 * `2 * corner` wide and round joins and the corners come out rounded. A full circle is two sub paths (use `fill-rule: evenodd`).
 */
export function arcPath(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  corner = 0,
): string {
  const thick = r1 - r0;
  if (!(thick > 0)) return '';
  const c = Math.max(0, Math.min(corner, (thick - 1) / 2));
  const outer = r1 - c;
  const inner = r0 > 0 ? r0 + c : 0;
  const span = a1 - a0;
  if (!(span > 0) || outer <= 0) return '';
  const da0 = c / Math.max(outer, 1);
  const di0 = inner > 0 ? c / inner : 0;
  if (span >= TAU - EPS) {
    const ring = `M${pt(cx, cy, outer, 0)}A${r2(outer)} ${r2(outer)} 0 1 1 ${pt(cx, cy, outer, Math.PI)}A${r2(outer)} ${r2(outer)} 0 1 1 ${pt(cx, cy, outer, 0)}Z`;
    return inner > 0
      ? `${ring}M${pt(cx, cy, inner, 0)}A${r2(inner)} ${r2(inner)} 0 1 0 ${pt(cx, cy, inner, Math.PI)}A${r2(inner)} ${r2(inner)} 0 1 0 ${pt(cx, cy, inner, 0)}Z`
      : ring;
  }
  const o0 = a0 + da0;
  const o1 = a1 - da0;
  if (o1 <= o0) return '';
  const large = o1 - o0 > Math.PI ? 1 : 0;
  const head = `M${pt(cx, cy, outer, o0)}A${r2(outer)} ${r2(outer)} 0 ${large} 1 ${pt(cx, cy, outer, o1)}`;
  if (inner <= 0) return `${head}L${r2(cx)} ${r2(cy)}Z`;
  const i0 = a0 + di0;
  const i1 = a1 - di0;
  const largeIn = i1 - i0 > Math.PI ? 1 : 0;
  return `${head}L${pt(cx, cy, inner, i1)}A${r2(inner)} ${r2(inner)} 0 ${largeIn} 0 ${pt(cx, cy, inner, i0)}Z`;
}

/** The track a donut or half donut sits on: the full ring (or the half) between two radii. */
export const trackPath = (
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  start: number,
  sweep: number,
): string => arcPath(cx, cy, r0, r1, start, start + sweep);

/** A rose (nightingale) slice reaches from `r0` out to a radius that grows with its value: by `area` (sqrt, honest to the eye) or by `radius` (linear). Never under 12% of the reach. */
export function roseRadius(
  value: number,
  max: number,
  r0: number,
  r1: number,
  mode: 'area' | 'radius' = 'area',
): number {
  if (!(max > 0) || !drawable(value)) return r0;
  const f = Math.min(1, value / max);
  return r0 + (r1 - r0) * Math.max(0.12, mode === 'area' ? Math.sqrt(f) : f);
}

/** Where a slice moves when it explodes: `dist` px along its middle angle. */
export const explodeVector = (mid: number, dist: number): { dx: number; dy: number } => ({
  dx: Math.round(Math.sin(mid) * dist * 100) / 100,
  dy: Math.round(-Math.cos(mid) * dist * 100) / 100,
});

/** The side of its anchor a label hangs on: right of the chart, left of it, or centred near the top and bottom. */
export function labelAnchor(mid: number): 'start' | 'end' | 'middle' {
  const s = Math.sin(mid);
  return s > 0.2 ? 'start' : s < -0.2 ? 'end' : 'middle';
}

/** Does a label `textWidth` px wide fit along the arc of a slice at radius `r`? (Inside labels are dropped when they do not.) */
export const fitsInside = (a0: number, a1: number, r: number, textWidth: number): boolean =>
  (a1 - a0) * r >= textWidth;

export type SunburstInput = { key: string; group?: string; value: number };
export type SunburstGroup = SliceAngle & { group: string; index: number };
export type SunburstLeaf = SliceAngle & { key: string; group: string; groupIndex: number };

export const UNGROUPED = 'Other';

/**
 * Two rings: the inner ring one slice per `group` (the sum of its rows), the outer ring the rows inside their group's angle. Groups and the rows in them follow `order`
 * (groups by their total). Rows that are not positive are left out.
 */
export function sunburstLayout(
  rows: readonly SunburstInput[],
  opts: { order?: SortOrder; start?: number; sweep?: number; gap?: number } = {},
): { groups: SunburstGroup[]; leaves: SunburstLeaf[] } {
  const order = opts.order ?? 'desc';
  const byGroup = new Map<string, SunburstInput[]>();
  for (const r of rows) {
    if (!drawable(r.value)) continue;
    const g = r.group?.trim() || UNGROUPED;
    byGroup.set(g, [...(byGroup.get(g) ?? []), r]);
  }
  const groups = sortItems(
    [...byGroup.entries()].map(([group, list]) => ({
      group,
      list,
      value: list.reduce((s, r) => s + r.value, 0),
    })),
    order,
  );
  const outer = layoutSlices(
    groups.map((g) => g.value),
    { start: opts.start, sweep: opts.sweep, gap: opts.gap },
  );
  const leaves: SunburstLeaf[] = [];
  groups.forEach((g, gi) => {
    const span = outer[gi];
    if (!span) return;
    const kids = sortItems(g.list, order);
    const inner = layoutSlices(
      kids.map((k) => k.value),
      { start: span.a0, sweep: span.a1 - span.a0, gap: (opts.gap ?? 0) / 2 },
    );
    kids.forEach((k, ki) => {
      const s = inner[ki];
      if (s)
        leaves.push({ ...s, frac: s.frac * span.frac, key: k.key, group: g.group, groupIndex: gi });
    });
  });
  return { groups: groups.map((g, i) => ({ ...outer[i], group: g.group, index: i })), leaves };
}
