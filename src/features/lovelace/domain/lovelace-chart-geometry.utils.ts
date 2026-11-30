import type { Pt, Scale } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { drawPieces, sliceWindow } from '@/features/lovelace/domain/lovelace-chart-data.utils';
import type { HitPoint, HitSeries } from '@/features/lovelace/domain/lovelace-chart-hit.utils';
import type { AxisId, MarkerMode } from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type {
  Bar,
  SceneOptions,
  SceneSeries,
  SeriesGeom,
  ValueLabel,
} from '@/features/lovelace/domain/lovelace-chart-scene.model';
import type { BarLayout, StackLayer } from '@/features/lovelace/domain/lovelace-chart-stack.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { medianStep } from '@/features/lovelace/domain/lovelace-series.utils';

// Pixel geometry of one series: its line pieces, bars, band, compare ghost, markers, value labels and the points the pointer can hit. Pure.

/** Most points that still get a marker each. */
export const MARKER_CAP = 120;

export type Frame = { x: Scale; y: Scale; from: number; to: number; width: number; base: number };

const px = (pieces: readonly (readonly SeriesPoint[])[], f: Frame): Pt[][] =>
  pieces.map((p) => p.map((q) => ({ x: f.x(q.t), y: f.y(q.v) })));

const pieceOpts = (s: SceneSeries, f: Frame, o: SceneOptions) => ({
  widthPx: f.width,
  mode: o.downsample,
  splitGaps: o.splitGaps && s.shape !== 'scatter',
  bars: s.shape === 'bar',
  sumBars: s.aggregate === 'sum' || s.aggregate === 'change',
});

/** Bars at the points of a series: centred on the time, `column` is the bar's place inside the slot. */
export function barsOf(
  pts: readonly SeriesPoint[],
  f: Frame,
  slotPx: number,
  layout: BarLayout,
  column: number,
): Bar[] {
  const left = layout.offsets[column] ?? 0;
  return pts.map((p) => ({
    t: p.t,
    x: f.x(p.t) - slotPx / 2 + left,
    w: layout.width,
    base: f.base,
    h: f.base - f.y(p.v),
  }));
}

/** Stacked bars of one layer: each from the total below to the total with it. */
export function stackedBars(
  layer: StackLayer,
  ts: readonly number[],
  f: Frame,
  slotPx: number,
  layout: BarLayout,
  column: number,
): Bar[] {
  const left = layout.offsets[column] ?? 0;
  const out: Bar[] = [];
  ts.forEach((t, i) => {
    if (layer.v[i] === null || layer.y1[i] <= layer.y0[i]) return;
    const base = f.y(layer.y0[i]);
    out.push({
      t,
      x: f.x(t) - slotPx / 2 + left,
      w: layout.width,
      base,
      h: base - f.y(layer.y1[i]),
    });
  });
  return out;
}

const markerMode = (s: SceneSeries, def: MarkerMode): MarkerMode =>
  s.marker === true ? 'all' : s.marker === false ? 'none' : def;

/** Markers of a series: every point (when there are few), nothing, and the last point. */
export function markersOf(
  pieces: readonly (readonly Pt[])[],
  mode: MarkerMode,
): { markers: Pt[]; last: Pt | null } {
  const flat = pieces.flat();
  const last = flat[flat.length - 1] ?? null;
  return {
    markers: mode === 'all' && flat.length <= MARKER_CAP ? flat : [],
    last: mode === 'none' ? null : last,
  };
}

/** The lowest and highest point of the drawn points (with their values), or only the last one. */
export function valueLabelsOf(
  pts: readonly { x: number; y: number; v: number }[],
  mode: SceneOptions['valueLabels'],
): ValueLabel[] {
  if (mode === 'none' || !pts.length) return [];
  const last = pts[pts.length - 1];
  if (mode === 'last') return [{ x: last.x, y: last.y, v: last.v, kind: 'last' }];
  const lo = pts.reduce((m, p) => (p.v < m.v ? p : m));
  const hi = pts.reduce((m, p) => (p.v > m.v ? p : m));
  return lo === hi
    ? [{ x: hi.x, y: hi.y, v: hi.v, kind: 'max' }]
    : [
        { x: lo.x, y: lo.y, v: lo.v, kind: 'min' },
        { x: hi.x, y: hi.y, v: hi.v, kind: 'max' },
      ];
}

/** What the pointer can hit: the drawn points. A point is "at" a time within 1.5 steps (a bar: half a slot). */
export function hitOf(
  key: string,
  pts: readonly HitPoint[],
  raw: readonly SeriesPoint[],
  slotMs?: number,
): HitSeries {
  const step = slotMs ?? Math.max(60_000, medianStep(raw));
  return { key, pts, tol: slotMs !== undefined ? slotMs / 2 : step * 1.5 };
}

type Common = { s: SceneSeries; axis: AxisId; base: number; f: Frame; o: SceneOptions };

/** Markers, value labels and hit points only exist where the plot shows them (a zoomed window keeps one point past each edge for the line, not for these). */
const geom = (c: Common, extra: Partial<SeriesGeom>): SeriesGeom => {
  const [x0, x1] = c.f.x.range;
  const inside = (x: number): boolean => x >= x0 - 0.5 && x <= x1 + 0.5;
  return {
    plan: c.s,
    label: c.s.label,
    color: c.s.color,
    unit: c.s.data.unit,
    axis: c.axis,
    pieces: [],
    lower: [],
    bars: [],
    band: null,
    prevPieces: [],
    prevBars: [],
    base: c.base,
    latest: c.s.data.points.length ? c.s.data.points[c.s.data.points.length - 1].v : null,
    ...extra,
    markers: (extra.markers ?? []).filter((m) => inside(m.x)),
    last: extra.last && inside(extra.last.x) ? extra.last : null,
    labels: (extra.labels ?? []).filter((l) => inside(l.x)),
    hit: extra.hit
      ? { ...extra.hit, pts: extra.hit.pts.filter((p) => inside(c.f.x(p.t))) }
      : { key: c.s.key, pts: [], tol: 0 },
  };
};

/** The band of a series between its min and max points (same times), as upper and lower pixel lines. */
function bandOf(s: SceneSeries, f: Frame): SeriesGeom['band'] {
  const { min, max } = s.data;
  if (!s.band || !min || !max || min.length < 2 || min.length !== max.length) return null;
  const win = sliceWindow(max, f.from, f.to);
  const start = win.length ? max.indexOf(win[0]) : -1;
  if (start < 0 || win.length < 2) return null;
  const low = min.slice(start, start + win.length);
  return {
    upper: win.map((p) => ({ x: f.x(p.t), y: f.y(p.v) })),
    lower: low.map((p) => ({ x: f.x(p.t), y: f.y(p.v) })),
  };
}

/** A line, area or scatter series that is not stacked. */
export function plainGeometry(c: Common): SeriesGeom {
  const { s, f, o } = c;
  const raw = drawPieces(s.data.points, f.from, f.to, pieceOpts(s, f, o));
  const pieces = px(raw, f);
  const flatRaw = raw.flat();
  const flat = pieces.flat();
  const { markers, last } = markersOf(pieces, markerMode(s, o.markers));
  return geom(c, {
    pieces,
    prevPieces: s.prev ? px(drawPieces(s.prev, f.from, f.to, pieceOpts(s, f, o)), f) : [],
    band: bandOf(s, f),
    markers,
    last,
    labels: valueLabelsOf(
      flatRaw.map((p, i) => ({ x: flat[i].x, y: flat[i].y, v: p.v })),
      o.valueLabels,
    ),
    hit: hitOf(
      s.key,
      flatRaw.map((p, i) => ({ t: p.t, v: p.v, y: flat[i].y })),
      s.data.points,
    ),
  });
}

/** A bar series that is not stacked. */
export function barGeometry(
  c: Common,
  slot: { ms: number; px: number },
  layout: BarLayout,
  column: number,
): SeriesGeom {
  const { s, f, o } = c;
  const [pts = []] = drawPieces(s.data.points, f.from, f.to, pieceOpts(s, f, o));
  const [prev = []] = s.prev ? drawPieces(s.prev, f.from, f.to, pieceOpts(s, f, o)) : [];
  const bars = barsOf(pts, f, slot.px, layout, column);
  return geom(c, {
    bars,
    prevBars: barsOf(prev, f, slot.px, layout, column),
    labels: valueLabelsOf(
      pts.map((p) => ({ x: f.x(p.t), y: f.y(p.v), v: p.v })),
      o.valueLabels,
    ),
    hit: hitOf(
      s.key,
      pts.map((p) => ({ t: p.t, v: p.v, y: f.y(p.v) })),
      pts,
      slot.ms,
    ),
  });
}

/** A stacked area layer: its top edge as the line, its lower edge for the fill. */
export function stackedAreaGeometry(
  c: Common,
  layer: StackLayer,
  ts: readonly number[],
): SeriesGeom {
  const { f, s, o } = c;
  const top = ts.map((t, i) => ({ x: f.x(t), y: f.y(layer.y1[i]) }));
  const low = ts.map((t, i) => ({ x: f.x(t), y: f.y(layer.y0[i]) }));
  const hits = ts.flatMap((t, i) =>
    layer.v[i] === null ? [] : [{ t, v: layer.v[i] as number, y: top[i].y }],
  );
  const { markers, last } = markersOf([top], markerMode(s, o.markers));
  return geom(c, {
    pieces: [top],
    lower: [low],
    markers,
    last,
    labels: valueLabelsOf(
      hits.map((h) => ({ x: f.x(h.t), y: h.y, v: h.v })),
      o.valueLabels,
    ),
    hit: hitOf(s.key, hits, s.data.points),
  });
}

/** A stacked bar layer. */
export function stackedBarGeometry(
  c: Common,
  layer: StackLayer,
  ts: readonly number[],
  slot: { ms: number; px: number },
  layout: BarLayout,
  column: number,
): SeriesGeom {
  const { f, o } = c;
  const bars = stackedBars(layer, ts, f, slot.px, layout, column);
  const hits = ts.flatMap((t, i) =>
    layer.v[i] === null ? [] : [{ t, v: layer.v[i] as number, y: f.y(layer.y1[i]) }],
  );
  return geom(c, {
    bars,
    labels: valueLabelsOf(
      hits.map((h) => ({ x: f.x(h.t), y: h.y, v: h.v })),
      o.valueLabels,
    ),
    hit: hitOf(c.s.key, hits, [], slot.ms),
  });
}
