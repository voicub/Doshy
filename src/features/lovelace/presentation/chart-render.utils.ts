import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  areaPath,
  bandPath,
  linePath,
  type Pt,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { ChartScene, SeriesGeom } from '@/features/lovelace/domain/lovelace-chart-scene.model';
import { barPath } from '@/features/lovelace/domain/lovelace-chart-stack.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import {
  annotationsSvg,
  axisLabelsSvg,
  axisLinesSvg,
  gridSvg,
  thresholdsSvg,
  zonesSvg,
  type GuideOptions,
} from '@/features/lovelace/presentation/chart-guides.utils';
import {
  fillOf,
  seriesStyle,
  type Fill,
  strokeStyle,
  textStyle,
} from '@/features/lovelace/presentation/chart-style.utils';
import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';

// The chart as SVG: the scene (pixels) plus the person's styles become layers: zones, grid, bands, compare ghosts, bars, areas, lines, thresholds, annotations, markers, value
// labels, axis labels. One path per series and kind, so 12 series stay light. Draw-in classes are always written; the stylesheet runs them only at the full tier.

const r = (n: number): string => (Math.round(n * 10) / 10).toString();

export type RenderOptions = GuideOptions & {
  animate: boolean;
  animated: boolean;
  compare: boolean;
  locale?: string;
  label: string;
  key: string;
};

const joinLines = (pieces: readonly (readonly Pt[])[], mode: SeriesGeom['plan']['mode']): string =>
  pieces.map((p) => linePath(p, mode)).join('');
const topOf = (pts: readonly Pt[][], fallback: number): number =>
  Math.min(fallback, ...pts.flat().map((p) => p.y));

/** A vertical fade from the colour at `top` to nothing (or `to`) at the baseline, in page units so every piece of a series fades together. */
const gradientDef = (id: string, top: number, base: number, fill: Fill, floor = 0): string => {
  const from = `stop-color:${fill.color};stop-opacity:${fill.opacity}`;
  const to = fill.to
    ? `stop-color:${fill.to};stop-opacity:${fill.opacity}`
    : `stop-color:${fill.color};stop-opacity:${+(fill.opacity * floor).toFixed(3)}`;
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${r(top)}" x2="0" y2="${r(base)}"><stop offset="0" style="${esc(from)}"/><stop offset="1" style="${esc(to)}"/></linearGradient>`;
};

const paint = (id: string, fill: Fill): string =>
  fill.gradient ? `fill:url(#${id})` : `fill:${fill.color};fill-opacity:${fill.opacity}`;

type Layers = {
  defs: string[];
  bands: string[];
  ghosts: string[];
  bars: string[];
  areas: string[];
  lines: string[];
  dots: string[];
  marks: string[];
  labels: string[];
};

function seriesLayers(ctx: CardContext, g: SeriesGeom, o: RenderOptions, out: Layers): void {
  const p = g.plan;
  const color = g.color;
  const vis = ctx.visible(p.shape === 'bar' ? 'bar' : 'line', p.entity);
  if (!vis) return;
  const draw = o.animate ? ' ch-draw' : '';
  // band
  if (g.band && ctx.visible('band', p.entity)) {
    const bs = ctx.style('band', p.entity);
    const bc = bs.color ? colorValue(bs.color) : color;
    out.bands.push(
      `<path class="ch-band" d="${bandPath(g.band.upper, g.band.lower, p.mode)}" style="fill:${bc};fill-opacity:${bs.fill ?? 0.16}"/>`,
    );
  }
  // compare ghost
  if (o.compare && g.prevPieces.length)
    out.ghosts.push(
      `<path class="ch-prev" d="${joinLines(g.prevPieces, p.mode)}" style="--dc-c:${color}"/>`,
    );
  if (o.compare && g.prevBars.length)
    out.ghosts.push(
      `<path class="ch-prev-bar" d="${g.prevBars.map((b) => barPath(b.x, b.base, b.w, b.h, 2)).join('')}" style="--dc-c:${color}"/>`,
    );
  // bars
  if (g.bars.length) {
    const fill = fillOf(ctx, 'bar', p, color);
    const radius = ctx.style('bar', p.entity).radius ?? 3;
    const id = `cb${p.key}`;
    const top = Math.min(g.base, ...g.bars.map((b) => g.base - b.h));
    out.defs.push(gradientDef(id, top, g.base, fill, 0.35));
    const d = g.bars.map((b) => barPath(b.x, b.base, b.w, b.h, radius)).join('');
    const st = seriesStyle(ctx, 'bar', p);
    out.bars.push(
      `<g class="${o.animate ? 'ch-grow' : ''}" style="transform-origin:0 ${r(g.base)}px"><path class="ch-bar" d="${d}" style="${esc(`${paint(id, fill)};${styleToSvg({ opacity: st.opacity, glow: o.animated ? st.glow : undefined, color })}`)}"/></g>`,
    );
    return void pushLabels(ctx, g, o, out);
  }
  // area (also a stepped line given a fill)
  const wantFill = p.shape === 'area' || (p.fill ?? 0) > 0;
  if (wantFill && g.pieces.length && ctx.visible('area', p.entity)) {
    const fill = fillOf(ctx, 'area', p, color);
    const id = `ca${p.key}`;
    out.defs.push(
      gradientDef(
        id,
        topOf(g.pieces, g.base),
        g.lower.length ? Math.max(...g.lower.flat().map((q) => q.y)) : g.base,
        fill,
      ),
    );
    const d = g.lower.length
      ? g.pieces.map((top, k) => bandPath(top, g.lower[k], p.mode)).join('')
      : g.pieces.map((pc) => areaPath(pc, g.base, p.mode)).join('');
    out.areas.push(
      `<path class="ch-area${o.animate ? ' ch-fade' : ''}" d="${d}" style="${esc(paint(id, fill))}"/>`,
    );
  }
  // line, scatter dots
  const stroke = strokeStyle(ctx, p, color, o.animated);
  if (p.shape === 'scatter') {
    const size = ctx.style('marker', p.entity).size ?? 7;
    out.dots.push(
      `<path class="ch-dots" d="${g.pieces
        .flat()
        .map((q) => `M${r(q.x)} ${r(q.y)}h0`)
        .join('')}" style="${esc(`${stroke.style};stroke-width:${Math.max(2, size - 1)}`)}"/>`,
    );
  } else if (g.pieces.length) {
    out.lines.push(
      `<path class="ch-line${stroke.dashed ? '' : draw}" pathLength="1" d="${joinLines(g.pieces, p.mode)}" style="${esc(stroke.style)}"/>`,
    );
  }
  pushMarks(ctx, g, out, color);
  pushLabels(ctx, g, o, out);
}

function pushMarks(ctx: CardContext, g: SeriesGeom, out: Layers, color: string): void {
  if (!ctx.visible('marker', g.plan.entity)) return;
  const ms = ctx.style('marker', g.plan.entity);
  const size = ms.size ?? 7;
  const mc = ms.color ? colorValue(ms.color) : color;
  if (g.markers.length)
    out.marks.push(
      `<path class="ch-marker" d="${g.markers.map((q) => `M${r(q.x)} ${r(q.y)}h0`).join('')}" style="${esc(`stroke:${mc};stroke-width:${size};stroke-linecap:round;${ms.opacity !== undefined ? `opacity:${ms.opacity}` : ''}`)}"/>`,
    );
  if (g.last && g.plan.shape !== 'scatter') {
    const anim = ctx.anim('marker', g.plan.entity);
    out.marks.push(
      `<circle class="ch-halo ${anim}" cx="${r(g.last.x)}" cy="${r(g.last.y)}" r="${r(size * 1.6)}" style="fill:${mc};fill-opacity:.22"/><circle class="ch-last" cx="${r(g.last.x)}" cy="${r(g.last.y)}" r="${r(size / 2 + 0.5)}" style="${esc(`fill:${mc};stroke:var(--ml-bg1);stroke-width:1.5`)}"/>`,
    );
  }
}

function pushLabels(ctx: CardContext, g: SeriesGeom, o: RenderOptions, out: Layers): void {
  if (!g.labels.length || !ctx.visible('labels')) return;
  const st = esc(`${textStyle(ctx, 'labels')};--dc-c:${g.color}`);
  for (const l of g.labels) {
    const below = l.kind === 'min';
    out.labels.push(
      `<text class="ch-t ch-val" x="${r(l.x)}" y="${r(l.y + (below ? 15 : -8))}" text-anchor="${l.kind === 'last' ? 'end' : 'middle'}" style="${st}">${esc(formatNumber(l.v, undefined, o.locale))}</text>`,
    );
  }
}

/** The whole chart SVG for a scene. Bars first, areas over them, lines on top, then guides. */
export function renderChart(ctx: CardContext, sc: ChartScene, o: RenderOptions): string {
  const out: Layers = {
    defs: [],
    bands: [],
    ghosts: [],
    bars: [],
    areas: [],
    lines: [],
    dots: [],
    marks: [],
    labels: [],
  };
  for (const g of sc.series) seriesLayers(ctx, g, o, out);
  const { x, y, w, h } = sc.plot;
  const clip = `<clipPath id="ch-clip"><rect x="${r(x - 2)}" y="${r(y - 4)}" width="${r(w + 4)}" height="${r(h + 8)}"/></clipPath>`;
  const body = [
    zonesSvg(ctx, sc, sc.thresholds),
    gridSvg(ctx, sc, o),
    out.bands,
    out.ghosts,
    out.bars,
    out.areas,
    out.lines,
    out.dots,
  ]
    .flat()
    .join('');
  return (
    `<svg class="ch-svg" viewBox="0 0 ${r(sc.size.w)} ${r(sc.size.h)}" width="${r(sc.size.w)}" height="${r(sc.size.h)}" role="img" aria-label="${esc(o.label)}" data-key="${esc(o.key)}">` +
    `<defs>${clip}${out.defs.join('')}</defs>` +
    `<g clip-path="url(#ch-clip)">${body}</g>` +
    axisLinesSvg(ctx, sc, o) +
    thresholdsSvg(ctx, sc, sc.thresholds, o) +
    annotationsSvg(ctx, sc, sc.annotations, o) +
    out.marks.join('') +
    out.labels.join('') +
    axisLabelsSvg(ctx, sc, o) +
    '</svg>'
  );
}
