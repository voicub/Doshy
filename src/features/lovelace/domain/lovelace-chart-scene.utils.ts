import {
  axisRange,
  textWidth,
  tickCount,
  tickLabels,
  xTickLabel,
} from '@/features/lovelace/domain/lovelace-chart-axes.utils';
import { sliceWindow } from '@/features/lovelace/domain/lovelace-chart-data.utils';
import {
  barGeometry,
  plainGeometry,
  stackedAreaGeometry,
  stackedBarGeometry,
  type Frame,
} from '@/features/lovelace/domain/lovelace-chart-geometry.utils';
import {
  linearScale,
  timeTicks,
  type Scale,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { AxisId } from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type {
  AxisGeom,
  Box,
  ChartScene,
  SceneInput,
  SceneSeries,
  SeriesGeom,
  XTick,
} from '@/features/lovelace/domain/lovelace-chart-scene.model';
import {
  barLayout,
  slotMs,
  stackSeries,
  stackTop,
  STACK_GRID,
  type Stacked,
} from '@/features/lovelace/domain/lovelace-chart-stack.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// The chart scene: from series, data and a size to every pixel a chart draws (axes, ticks, lines, bars, bands, thresholds, annotations, the points the pointer can hit). Pure, so
// the geometry is tested without a page; the renderer only turns it into SVG with the person's styles.

const MIN_PLOT = 40;
const PAD = 8;
const AXIS_GAP = 8;

type Extent = { lo: number; hi: number };
const grow = (e: Extent, v: number): void => {
  if (v < e.lo) e.lo = v;
  if (v > e.hi) e.hi = v;
};
const fresh = (): Extent => ({ lo: Infinity, hi: -Infinity });

const stackGroup = (s: SceneSeries, axis: AxisId): string => `${axis}:${s.shape}`;

/** The window of a stack group's raw points (the slice of each series that the stack is built from). */
const stackInputs = (members: readonly SceneSeries[], d0: number, d1: number) =>
  members.map((s) => ({
    key: s.key,
    pts: sliceWindow(s.data.points, d0, d1) as readonly SeriesPoint[],
  }));

const TICK_GAP = 8;
const TICK_LINE = 1.4;

/** A filter keeping a value tick only while it is at least `gap` px from the last one kept: a short plot gets every second or third tick, not labels on top of each other. */
function spacedBy(gap: number): (t: { pos: number }) => boolean {
  let last = Infinity;
  return (t) => {
    if (Math.abs(last - t.pos) < gap) return false;
    last = t.pos;
    return true;
  };
}

function xTicksOf(
  x: Scale,
  plot: Box,
  d0: number,
  d1: number,
  font: number,
  locale?: string,
): XTick[] {
  const span = d1 - d0;
  const out: XTick[] = [];
  let free = -Infinity; // the right edge of the last label kept: a label that would touch it is dropped
  for (const t of timeTicks(d0, d1, Math.max(2, Math.min(10, Math.round(plot.w / 64))))) {
    const label = xTickLabel(t, span, locale);
    const px = x(t);
    const width = label.length * font * 0.6;
    const anchor =
      px - width / 2 < plot.x - 4
        ? 'start'
        : px + width / 2 > plot.x + plot.w + 4
          ? 'end'
          : 'middle';
    const left = anchor === 'start' ? px : anchor === 'end' ? px - width : px - width / 2;
    if (left < free + TICK_GAP) continue;
    free = left + width;
    out.push({ t, x: px, label, anchor });
  }
  return out;
}

export function buildScene(i: SceneInput): ChartScene {
  const { size, opts, window: win } = i;
  const font = opts.font;
  const notes: string[] = [];
  const axisOf = (s: SceneSeries): AxisId | null => i.axes.axis[s.key] ?? null;
  for (const key of i.axes.skipped) {
    const s = i.series.find((x) => x.key === key);
    if (s)
      notes.push(
        `${s.label} is not drawn: its unit (${s.data.unit || 'none'}) does not fit the axes (${Object.values(i.axes.units).join(' and ')}). Set axis: left or right on it to draw it anyway.`,
      );
  }
  for (const a of i.axes.mixed)
    notes.push(
      `The ${a} axis mixes units: ${i.series
        .filter((s) => axisOf(s) === a)
        .map((s) => s.data.unit || 'none')
        .filter((u, k, l) => l.indexOf(u) === k)
        .join(', ')}.`,
    );
  for (const s of i.series)
    if (s.data.unitMismatch)
      notes.push(
        `${s.label} cannot be converted to ${s.unit}: it stays in ${s.data.unit || 'its own unit'}.`,
      );

  const visible = i.series.filter(
    (s) => !i.hidden.has(s.key) && axisOf(s) !== null && s.data.points.length > 0,
  );
  const hasBars = visible.some((s) => s.shape === 'bar');
  const barSource = visible
    .filter((s) => s.shape === 'bar')
    .sort((a, b) => b.data.points.length - a.data.points.length)[0];
  const slot = hasBars
    ? slotMs(
        barSource.data.points.map((p) => p.t),
        i.bucketMs,
      )
    : 0;
  const d0 = win.from - slot / 2;
  const d1 = win.to + slot / 2;

  // stacks first: the totals decide the range
  const stacks = new Map<string, { members: SceneSeries[]; stacked: Stacked }>();
  if (i.stacked) {
    const groups = new Map<string, SceneSeries[]>();
    for (const s of visible)
      if (s.shape === 'bar' || s.shape === 'area')
        groups.set(stackGroup(s, axisOf(s) as AxisId), [
          ...(groups.get(stackGroup(s, axisOf(s) as AxisId)) ?? []),
          s,
        ]);
    for (const [k, members] of groups)
      stacks.set(k, {
        members,
        stacked: stackSeries(stackInputs(members, d0, d1), {
          mode: members[0].shape === 'bar' ? 'union' : 'grid',
          from: d0,
          to: d1,
          n: Math.min(STACK_GRID, Math.round(size.w / 3)),
        }),
      });
  }

  const ext: Record<AxisId, Extent> = { left: fresh(), right: fresh() };
  const zero: Record<AxisId, boolean> = { left: false, right: false };
  for (const s of visible) {
    const a = axisOf(s) as AxisId;
    if (s.shape === 'bar' || (i.stacked && s.shape === 'area')) zero[a] = true;
    if (i.stacked && (s.shape === 'bar' || s.shape === 'area')) continue;
    const inside = sliceWindow(s.data.points, d0, d1);
    const strict = inside.filter((p) => p.t >= d0 && p.t <= d1);
    for (const p of strict.length ? strict : inside) grow(ext[a], p.v);
    for (const b of [
      ...sliceWindow(s.data.min ?? [], d0, d1),
      ...sliceWindow(s.data.max ?? [], d0, d1),
      ...sliceWindow(s.prev ?? [], d0, d1),
    ])
      grow(ext[a], b.v);
  }
  for (const { members, stacked } of stacks.values()) {
    const a = axisOf(members[0]) as AxisId;
    grow(ext[a], 0);
    grow(ext[a], stackTop(stacked));
  }
  const present = (a: AxisId): boolean => visible.some((s) => axisOf(s) === a);
  const home = (a: AxisId): AxisId => (present(a) ? a : present('left') ? 'left' : 'right');
  for (const t of i.thresholds) grow(ext[home(t.axis)], t.value);

  const units = i.axes.units;
  const showUnits =
    opts.showAxes && (['left', 'right'] as const).some((a) => present(a) && units[a]);
  const top = PAD + (showUnits ? font + 4 : 0);
  const bottom = opts.showAxes ? font + 12 : 6;
  const plotH = Math.max(MIN_PLOT, size.h - top - bottom);
  const limits: Record<AxisId, { min?: number; max?: number }> = {
    left: { min: opts.yMin, max: opts.yMax },
    right: { min: opts.y2Min, max: opts.y2Max },
  };

  const domains = {} as Record<
    AxisId,
    { dom: [number, number]; ticks: number[]; labels: string[] }
  >;
  for (const a of ['left', 'right'] as const) {
    if (!present(a)) continue;
    const { domain: dom, ticks } = axisRange({
      lo: ext[a].lo,
      hi: ext[a].hi,
      zero: opts.yZero ?? zero[a],
      ...limits[a],
      count: tickCount(plotH),
    });
    domains[a] = { dom, ticks, labels: tickLabels(ticks, opts.decimals, opts.locale) };
  }
  const leftW =
    opts.showAxes && domains.left ? textWidth(domains.left.labels, font) + AXIS_GAP : PAD;
  const rightW =
    opts.showAxes && domains.right ? textWidth(domains.right.labels, font) + AXIS_GAP : PAD + 4;
  const plot: Box = { x: leftW, y: top, w: Math.max(MIN_PLOT, size.w - leftW - rightW), h: plotH };
  const x = linearScale(d0, d1, plot.x, plot.x + plot.w);

  const axes: Partial<Record<AxisId, AxisGeom>> = {};
  for (const a of ['left', 'right'] as const) {
    const d = domains[a];
    if (!d) continue;
    const scale = linearScale(d.dom[0], d.dom[1], plot.y + plot.h, plot.y);
    axes[a] = {
      id: a,
      domain: d.dom,
      scale,
      unit: units[a] ?? '',
      mixed: i.axes.mixed.includes(a),
      ticks: d.ticks
        .map((v, k) => ({ v, pos: scale(v), label: d.labels[k] }))
        .filter(spacedBy(font * TICK_LINE)),
    };
  }

  // geometry
  const slotPx = slot ? (slot / (d1 - d0)) * plot.w : 0;
  const columns = new Map<string, number>();
  for (const s of visible)
    if (s.shape === 'bar')
      columns.set(i.stacked ? stackGroup(s, axisOf(s) as AxisId) : s.key, columns.size);
  const layout = barLayout(slotPx, columns.size, opts.barMax);
  const geoms: SeriesGeom[] = [];
  for (const s of visible) {
    const a = axisOf(s) as AxisId;
    const scale = (axes[a] as AxisGeom).scale;
    const [lo, hi] = (axes[a] as AxisGeom).domain;
    const base = scale(lo <= 0 && hi >= 0 ? 0 : lo > 0 ? lo : hi);
    const f: Frame = { x, y: scale, from: win.from, to: win.to, width: plot.w, base };
    const c = { s, axis: a, base, f, o: opts };
    const group = stacks.get(stackGroup(s, a));
    const layer = group?.stacked.layers.find((l) => l.key === s.key);
    const column = columns.get(i.stacked ? stackGroup(s, a) : s.key) ?? 0;
    if (group && layer && s.shape === 'bar')
      geoms.push(
        stackedBarGeometry(c, layer, group.stacked.ts, { ms: slot, px: slotPx }, layout, column),
      );
    else if (group && layer) geoms.push(stackedAreaGeometry(c, layer, group.stacked.ts));
    else if (s.shape === 'bar')
      geoms.push(barGeometry(c, { ms: slot, px: slotPx }, layout, column));
    else geoms.push(plainGeometry(c));
  }

  const scaleOf = (a: AxisId): Scale | null => axes[home(a)]?.scale ?? null;
  const thresholds = i.thresholds.flatMap((t) => {
    const sc = scaleOf(t.axis);
    const y = sc ? sc(t.value) : NaN;
    return sc && y >= plot.y - 0.5 && y <= plot.y + plot.h + 0.5 ? [{ plan: t, y }] : [];
  });
  const annotations = i.annotations.flatMap((an) => {
    const sc = scaleOf(an.axis);
    const ax = an.time === null ? null : x(an.time);
    if (ax !== null && (ax < plot.x - 0.5 || ax > plot.x + plot.w + 0.5)) return [];
    const ay = an.value === undefined || !sc ? null : sc(an.value);
    if (ay !== null && (ay < plot.y - 0.5 || ay > plot.y + plot.h + 0.5)) return [];
    return [{ plan: an, x: ax, y: ay }];
  });

  return {
    size,
    plot,
    domain: [d0, d1],
    window: win,
    x,
    left: axes.left ?? null,
    right: axes.right ?? null,
    xTicks: xTicksOf(x, plot, d0, d1, font, opts.locale),
    series: geoms,
    thresholds,
    annotations,
    slot: hasBars ? { ms: slot, px: slotPx } : null,
    notes,
    empty: visible.length === 0 || geoms.every((g) => !g.pieces.length && !g.bars.length),
  };
}
