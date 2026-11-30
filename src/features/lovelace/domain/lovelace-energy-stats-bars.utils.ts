import {
  linearScale,
  niceDomain,
  niceTicks,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { Flows } from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';

// The bars of the energy bars card as plain geometry: which segments each bucket stacks, where each one sits in the plot, rounded bar paths and the y axis. Pure.

export const BAR_MODES = ['stacked', 'grouped', 'consumption', 'production'] as const;
export type BarMode = (typeof BAR_MODES)[number];
/** The element a segment is styled by (`bar_<key>`; battery charge shares `bar_battery`). */
export type BarKey = 'consumption' | 'solar' | 'import' | 'export' | 'battery' | 'batteryIn';

export type Segment = { key: BarKey; v: number };
/** One bar: segments above the baseline (bottom to top) and below it (top to bottom). */
export type Stack = { pos: Segment[]; neg: Segment[] };

/** What the measured series of one bucket are (kWh). */
export type BucketEnergy = {
  gridImport: number;
  gridExport: number;
  solar: number;
  batteryOut: number;
  batteryIn: number;
  flows: Flows;
};

const seg = (key: BarKey, v: number): Segment => ({ key, v: Math.max(0, v) });
const live = (s: Segment[]): Segment[] => s.filter((x) => x.v > 0);

/** The bars of one bucket for a mode: measured sources above the line and what leaves below (stacked), the supply of the home next to the solar production (grouped), or one plain bar. */
export function stacksOf(mode: BarMode, b: BucketEnergy): Stack[] {
  const f = b.flows;
  if (mode === 'consumption') return [{ pos: live([seg('consumption', f.home)]), neg: [] }];
  if (mode === 'production') return [{ pos: live([seg('solar', b.solar)]), neg: [] }];
  if (mode === 'grouped')
    return [
      {
        pos: live([
          seg('solar', f.solarToHome),
          seg('battery', f.batteryToHome),
          seg('import', f.gridToHome),
        ]),
        neg: [],
      },
      {
        pos: live([seg('solar', f.solarToHome + f.solarToBattery), seg('export', f.solarToGrid)]),
        neg: [],
      },
    ];
  return [
    {
      pos: live([seg('import', b.gridImport), seg('solar', b.solar), seg('battery', b.batteryOut)]),
      neg: live([seg('export', b.gridExport), seg('batteryIn', b.batteryIn)]),
    },
  ];
}

export const stackTop = (s: Stack): number => s.pos.reduce((a, x) => a + x.v, 0);
export const stackDepth = (s: Stack): number => s.neg.reduce((a, x) => a + x.v, 0);

export type PlacedSegment = Segment & {
  x: number;
  y: number;
  w: number;
  h: number;
  round: 'top' | 'bottom' | 'none';
  index: number;
};
export type PlacedBar = { bucket: number; group: number; segments: PlacedSegment[] };
export type BarLayout = {
  bars: PlacedBar[];
  /** pixel centre and width of the slot of every bucket */ slots: { x: number; w: number }[];
  ticks: { v: number; y: number }[];
  /** the y of the zero line */ zero: number;
  domain: [number, number];
  /** the width of one bar */ barWidth: number;
};
export type PlotBox = { x: number; y: number; w: number; h: number };
export type LayoutOptions = {
  /** the largest a bar may be, px */ maxBar?: number;
  /** share of a slot left empty, 0..0.8 */ gap?: number;
  /** y ticks wanted */ ticks?: number;
};

const SEGMENT_GAP = 0.6;

/** Places the stacks of every bucket in a plot box. `stacks[bucket]` has one stack (two when grouped). */
export function layoutBars(
  stacks: readonly (readonly Stack[])[],
  box: PlotBox,
  opts: LayoutOptions = {},
): BarLayout {
  const top = Math.max(0, ...stacks.flatMap((g) => g.map(stackTop)));
  const depth = Math.max(0, ...stacks.flatMap((g) => g.map(stackDepth)));
  const [lo, hi] = niceDomain(-depth, top > 0 || depth > 0 ? top : 1, {
    zero: true,
    pad: 0.04,
    count: opts.ticks ?? 4,
  });
  const y = linearScale(lo, hi, box.y + box.h, box.y);
  const n = Math.max(1, stacks.length);
  const slotW = box.w / n;
  const gap = Math.min(0.8, Math.max(0, opts.gap ?? 0.28));
  const groupW = Math.min(opts.maxBar ?? 56, slotW * (1 - gap));
  const perGroup = Math.max(1, ...stacks.map((g) => g.length));
  const inner = perGroup > 1 ? Math.min(3, groupW * 0.06) : 0;
  const barW = Math.max(1, (groupW - inner * (perGroup - 1)) / perGroup);
  const bars: PlacedBar[] = [];
  const slots = stacks.map((_, i) => ({ x: box.x + slotW * i, w: slotW }));
  stacks.forEach((group, bucket) => {
    group.forEach((stack, g) => {
      const x = box.x + slotW * bucket + (slotW - groupW) / 2 + g * (barW + inner);
      const segments: PlacedSegment[] = [];
      let acc = 0;
      stack.pos.forEach((s, index) => {
        const y1 = y(acc);
        const y0 = y(acc + s.v);
        const last = index === stack.pos.length - 1;
        segments.push({
          ...s,
          x,
          w: barW,
          y: y0,
          h: Math.max(0, y1 - y0 - (index === 0 ? 0 : SEGMENT_GAP)),
          round: last ? 'top' : 'none',
          index,
        });
        acc += s.v;
      });
      acc = 0;
      stack.neg.forEach((s, k) => {
        const y0 = y(-acc);
        const y1 = y(-(acc + s.v));
        const last = k === stack.neg.length - 1;
        segments.push({
          ...s,
          x,
          w: barW,
          y: y0 + (k === 0 ? 0 : SEGMENT_GAP),
          h: Math.max(0, y1 - y0 - (k === 0 ? 0 : SEGMENT_GAP)),
          round: last ? 'bottom' : 'none',
          index: stack.pos.length + k,
        });
        acc += s.v;
      });
      bars.push({ bucket, group: g, segments });
    });
  });
  const ticks = niceTicks(lo, hi, opts.ticks ?? 4).map((v) => ({ v, y: y(v) }));
  return { bars, slots, ticks, zero: y(0), domain: [lo, hi], barWidth: barW };
}

const r2 = (n: number): string => (Math.round(n * 100) / 100).toString();

/** A bar segment as a path with the corner radius on its top or bottom edge only (the stack reads as one rounded bar). The radius never exceeds the shape. */
export function barPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  round: 'top' | 'bottom' | 'none',
): string {
  if (!(w > 0) || !(h > 0)) return '';
  const rad = round === 'none' ? 0 : Math.max(0, Math.min(radius, w / 2, h));
  const x1 = x + w;
  const y1 = y + h;
  if (rad === 0) return `M${r2(x)} ${r2(y)}H${r2(x1)}V${r2(y1)}H${r2(x)}Z`;
  if (round === 'top')
    return `M${r2(x)} ${r2(y1)}V${r2(y + rad)}Q${r2(x)} ${r2(y)} ${r2(x + rad)} ${r2(y)}H${r2(x1 - rad)}Q${r2(x1)} ${r2(y)} ${r2(x1)} ${r2(y + rad)}V${r2(y1)}Z`;
  return `M${r2(x)} ${r2(y)}H${r2(x1)}V${r2(y1 - rad)}Q${r2(x1)} ${r2(y1)} ${r2(x1 - rad)} ${r2(y1)}H${r2(x + rad)}Q${r2(x)} ${r2(y1)} ${r2(x)} ${r2(y1 - rad)}Z`;
}
