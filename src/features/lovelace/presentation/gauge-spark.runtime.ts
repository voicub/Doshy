import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type {
  SparkGeometry,
  SparkMode,
} from '@/features/lovelace/domain/lovelace-gauge-trend.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { svgAt, widthOf } from '@/features/lovelace/presentation/gauge-svg.runtime';

// The drawing of a sparkline, shared by the stat tile (a graph behind or beside the number) and the sparkline card: line, area, bars or dots, the last point and the extremes.
// The elements are `line`, `area`, `bars`, `dots`, `last`, `min` and `max`. The box is drawn at its real pixel size (the card measures it) so circles stay round.

const MAX_DOTS = 60;
const DEFAULT_LINE = 2;

export type SparkDraw = {
  geo: SparkGeometry;
  w: number;
  h: number;
  mode: SparkMode;
  /** the colour when the element styles give none, CSS */ color: string;
  /** a unique prefix for the gradient ids */ uid: string;
  /** which tile this is (`data-spark`, for the hover) */ key: string;
  showLast: boolean;
  showMinMax: boolean;
  entityId?: string;
  /** formats a value for the tooltips of the extremes */ fmt: (v: number) => string;
};

function areaDef(ctx: CardContext, d: SparkDraw): { def: string; fill: string } {
  const s = ctx.style('area', d.entityId);
  const color = colorValue(s.color) || d.color;
  const id = `${d.uid}-a`;
  if (s.gradient === false)
    return { def: '', fill: `fill:${color};fill-opacity:${s.fill ?? 0.18}` };
  const to = colorValue(s.gradient_to);
  const top = typeof s.fill === 'number' ? s.fill : 0.55;
  return {
    def: `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${color};stop-opacity:${top}"/><stop offset="1" style="stop-color:${to || color};stop-opacity:0.04"/></linearGradient>`,
    fill: `fill:url(#${id});fill-opacity:1`,
  };
}

export function sparkSvg(ctx: CardContext, d: SparkDraw): string {
  const { geo, w, h } = d;
  if (!(w > 0) || !(h > 0)) return '';
  if (!geo.marks.length)
    return `<svg class="sp-svg" viewBox="0 0 ${w} ${h}" data-spark="${esc(d.key)}"><line class="sp-none" x1="2" x2="${w - 2}" y1="${h / 2}" y2="${h / 2}"/></svg>`;
  const e = d.entityId;
  let body = '';
  let defs = '';
  if (d.mode === 'area' && geo.area && ctx.visible('area', e)) {
    const a = areaDef(ctx, d);
    defs += a.def;
    body += `<path ${svgAt(ctx, 'area', 'sp-area', d.color, a.fill, e)} d="${geo.area}"/>`;
  }
  if ((d.mode === 'line' || d.mode === 'area') && ctx.visible('line', e))
    body += `<path ${svgAt(ctx, 'line', 'sp-line', d.color, '', e)} d="${geo.line}" pathLength="100" stroke-width="${widthOf(ctx, 'line', DEFAULT_LINE, e)}"/>`;
  if (d.mode === 'bars' && ctx.visible('bars', e))
    body += `<g ${svgAt(ctx, 'bars', 'sp-bars', d.color, '', e)}>${geo.bars.map((b) => `<rect x="${+b.x.toFixed(1)}" y="${+b.y.toFixed(1)}" width="${+b.w.toFixed(1)}" height="${+b.h.toFixed(1)}" rx="${Math.min(2, b.w / 2)}"/>`).join('')}</g>`;
  if (d.mode === 'dots' && ctx.visible('dots', e)) {
    const step = Math.max(1, Math.ceil(geo.marks.length / MAX_DOTS));
    const r = Math.max(1, (ctx.style('dots', e).size ?? 4) / 2);
    body += `<g ${svgAt(ctx, 'dots', 'sp-dots', d.color, '', e)}>${geo.marks
      .filter((_, i) => i % step === 0)
      .map((m) => `<circle cx="${+m.x.toFixed(1)}" cy="${+m.y.toFixed(1)}" r="${r}"/>`)
      .join('')}</g>`;
  }
  if (d.showMinMax && geo.hi && geo.lo && geo.hi.y !== geo.lo.y) {
    if (ctx.visible('max', e))
      body += `<circle ${svgAt(ctx, 'max', 'sp-ext', 'var(--dc-accent2)', '', e)} cx="${geo.hi.x}" cy="${geo.hi.y}" r="${(ctx.style('max', e).size ?? 5) / 2}" data-tip="Highest\n${esc(d.fmt(geo.hi.v))}"/>`;
    if (ctx.visible('min', e))
      body += `<circle ${svgAt(ctx, 'min', 'sp-ext', 'var(--dc-accent)', '', e)} cx="${geo.lo.x}" cy="${geo.lo.y}" r="${(ctx.style('min', e).size ?? 5) / 2}" data-tip="Lowest\n${esc(d.fmt(geo.lo.v))}"/>`;
  }
  if (d.showLast && geo.last && ctx.visible('last', e)) {
    const r = (ctx.style('last', e).size ?? 6) / 2;
    body += `<circle class="sp-halo" cx="${geo.last.x}" cy="${geo.last.y}" r="${r + 3}" style="--dc-c:${esc(colorValue(ctx.style('last', e).color) || d.color)}"/><circle ${svgAt(ctx, 'last', 'sp-last', d.color, '', e)} cx="${geo.last.x}" cy="${geo.last.y}" r="${r}"/>`;
  }
  return `<svg class="sp-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" data-spark="${esc(d.key)}" data-w="${w}" data-h="${h}">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`;
}

export const SPARK_CSS = `
.sp-svg { display: block; width: 100%; height: 100%; overflow: visible; }
.sp-line, .sp-area { vector-effect: none; }
.sp-line { fill: none; stroke: var(--dc-c); stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 calc(var(--ml-glow, .3) * 5px) color-mix(in srgb, var(--dc-c) 60%, transparent)); }
.sp-bars rect, .sp-dots circle { fill: var(--dc-c); }
.sp-ext { fill: var(--dc-c); stroke: rgb(var(--ml-bg1-rgb) / .9); stroke-width: 1.5; }
.sp-last { fill: var(--dc-c); stroke: rgb(var(--ml-bg1-rgb) / .9); stroke-width: 1.5; }
.sp-halo { fill: var(--dc-c); opacity: .22; }
.sp-none { stroke: rgb(var(--ml-text-rgb) / .2); stroke-dasharray: 3 4; stroke-width: 1.5; }
.sp-cross { stroke: rgb(var(--ml-text-rgb) / .45); stroke-width: 1; pointer-events: none; }
.sp-cursor { fill: var(--ml-text); stroke: rgb(var(--ml-bg1-rgb) / .9); stroke-width: 1.5; pointer-events: none; }
[data-dc-anim='1'] .sp-halo { animation: sp-halo 2.4s ease-out infinite; transform-box: fill-box; transform-origin: center; }
@keyframes sp-halo { 0% { transform: scale(.6); opacity: .4; } 100% { transform: scale(1.8); opacity: 0; } }
[data-dc-anim='1'] .sp-line { animation: sp-draw 1.1s cubic-bezier(.25, .8, .25, 1) both; stroke-dasharray: 100; stroke-dashoffset: 0; }
@keyframes sp-draw { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }
`;
