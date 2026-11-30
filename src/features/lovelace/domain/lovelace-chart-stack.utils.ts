import { stackLayers } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { medianStep, valueAt } from '@/features/lovelace/domain/lovelace-series.utils';

// Stacked bars and stacked areas, and the width of bars: series are put on one common time axis, stacked in order, and bars share a slot between them. Pure.

export type StackInput = { key: string; pts: readonly SeriesPoint[] };
export type StackLayer = {
  key: string;
  /** the series' own value per time (null: it has none there) */ v: (number | null)[];
  /** the running total below the layer and with it, per time */ y0: number[];
  y1: number[];
};
export type Stacked = { ts: number[]; layers: StackLayer[] };

/** Most grid samples of a stacked area (the series have different timestamps, so they are sampled on a common grid). */
export const STACK_GRID = 240;

/**
 * Series stacked on one time axis. `union`: the times are the union of the series' own (bars: every series has the buckets of the period). `grid`: `n + 1` equal steps from `from`
 * to `to`, each series interpolated (areas from raw history). A series without a value at a time adds nothing there; negative values add nothing (a stack is for amounts).
 */
export function stackSeries(
  inputs: readonly StackInput[],
  o: { mode: 'union' | 'grid'; from: number; to: number; n?: number },
): Stacked {
  if (!inputs.length) return { ts: [], layers: [] };
  let ts: number[];
  let values: (number | null)[][];
  if (o.mode === 'union') {
    ts = [...new Set(inputs.flatMap((i) => i.pts.map((p) => p.t)))].sort((a, b) => a - b);
    values = inputs.map((i) => {
      const at = new Map(i.pts.map((p) => [p.t, p.v] as const));
      return ts.map((t) => at.get(t) ?? null);
    });
  } else {
    const n = Math.max(1, Math.min(STACK_GRID, o.n ?? STACK_GRID));
    ts = Array.from({ length: n + 1 }, (_, k) => o.from + ((o.to - o.from) * k) / n);
    values = inputs.map((i) => ts.map((t) => valueAt(i.pts as SeriesPoint[], t)));
  }
  const layers = stackLayers(values);
  return {
    ts,
    layers: layers.map((l, k) => ({ key: inputs[k].key, v: values[k], y0: l.y0, y1: l.y1 })),
  };
}

/** The highest total of a stack (0 for an empty one). */
export const stackTop = (s: Stacked): number =>
  s.layers.length ? Math.max(0, ...s.layers[s.layers.length - 1].y1) : 0;

/** The distance in ms between neighbouring bars: the usual step of the times, or `fallbackMs` for one bar. */
export function slotMs(ts: readonly number[], fallbackMs: number): number {
  const step = medianStep(ts.map((t) => ({ t, v: 0 })));
  return step > 0 ? step : fallbackMs;
}

export type BarLayout = {
  width: number;
  /** offset of each bar's left edge from the slot's left edge, px */ offsets: number[];
  /** the bars together, px */ group: number;
};

const BAR_GAP = 0.22;
const BAR_INNER = 1.5;
const BAR_MAX = 64;

/** Where `n` bars sit in a slot `slotPx` wide: the bars share 78% of the slot, side by side, each at most `maxWidth` (default 64) px wide, centred in the slot. */
export function barLayout(slotPx: number, n: number, maxWidth = BAR_MAX): BarLayout {
  const count = Math.max(1, n);
  const room = Math.max(1, slotPx * (1 - BAR_GAP));
  const width = Math.max(1, Math.min(maxWidth, (room - (count - 1) * BAR_INNER) / count));
  const group = width * count + (count - 1) * BAR_INNER;
  const start = (slotPx - group) / 2;
  return {
    width,
    group,
    offsets: Array.from({ length: count }, (_, i) => start + i * (width + BAR_INNER)),
  };
}

/** A rounded bar as a path: `r` rounds the end away from the baseline. `h` is signed (negative hangs below the baseline `y`). Tiny bars get a smaller radius. */
export function barPath(x: number, base: number, w: number, h: number, r: number): string {
  if (!(w > 0) || h === 0 || !Number.isFinite(h)) return '';
  const rr = Math.max(0, Math.min(r, w / 2, Math.abs(h)));
  const f = (n: number) => (Math.round(n * 100) / 100).toString();
  const top = base - h;
  const dir = h > 0 ? 1 : -1;
  const tip = top + dir * rr; // where the straight side meets the round end
  return `M${f(x)} ${f(base)}V${f(tip)}Q${f(x)} ${f(top)} ${f(x + rr)} ${f(top)}H${f(x + w - rr)}Q${f(x + w)} ${f(top)} ${f(x + w)} ${f(tip)}V${f(base)}Z`;
}
