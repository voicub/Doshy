import {
  areaPath,
  linePath,
  linearScale,
  niceDomain,
  timeLabel,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { downsample } from '@/features/lovelace/domain/lovelace-series.utils';
import type { PowerNowConfig } from '@/features/lovelace/domain/lovelace-power-now.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { powerParts } from '@/features/lovelace/domain/lovelace-energy-flow-format.utils';

// The sparkline and the ring gauge of doshy-power-now as SVG text. Presentation.

export const SPARK_H = 76;
const PAD = { l: 3, r: 9, t: 8, b: 4 };
const AREA_FILL = 0.4;

export type SparkInput = {
  points: readonly SeriesPoint[];
  now: number;
  windowMs: number;
  current: number;
  dayMax: number | null;
  width: number;
  locale?: string;
};

export function sparkHtml(
  ctx: CardContext,
  cfg: PowerNowConfig,
  s: SparkInput,
  level: string,
  unitText: (w: number) => string,
): string {
  if (cfg.spark === 'none' || !ctx.visible('sparkline')) return '';
  const w = Math.max(120, s.width);
  const from = s.now - s.windowMs;
  const pts = [...s.points, { t: s.now, v: s.current }];
  const shown = downsample(
    pts.length > 1
      ? pts
      : [
          { t: from, v: s.current },
          { t: s.now, v: s.current },
        ],
    w,
  );
  const top = Math.max(
    ...shown.map((p) => p.v),
    cfg.showMax && s.dayMax && s.dayMax <= Math.max(...shown.map((p) => p.v)) * 1.6 ? s.dayMax : 0,
  );
  const [d0, d1] = niceDomain(0, Math.max(top, 1), { zero: true, pad: 0.1 });
  const x = linearScale(from, s.now, PAD.l, w - PAD.r);
  const y = linearScale(d0, d1, SPARK_H - PAD.b, PAD.t);
  const xy = shown.map((p) => ({ x: x(p.t), y: y(p.v) }));
  const line = ctx.style('sparkline');
  const area = ctx.style('sparkline_area');
  const lineColor = line.color ? colorValue(line.color) : level;
  const areaColor = area.color ? colorValue(area.color) : lineColor;
  const to = area.gradient_to ? colorValue(area.gradient_to) : areaColor;
  const fade = area.gradient !== false;
  const op = typeof area.fill === 'number' ? area.fill : AREA_FILL;
  const last = xy[xy.length - 1];
  const showArea = cfg.spark === 'area' && ctx.visible('sparkline_area');
  const defs = showArea
    ? `<defs><linearGradient id="pn-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${areaColor}" stop-opacity="${op}"/><stop offset="1" stop-color="${to}" stop-opacity="${fade ? 0 : op}"/></linearGradient></defs>`
    : '';
  const marker =
    cfg.showMax && s.dayMax !== null && s.dayMax > 0 && s.dayMax <= d1 && ctx.visible('max_marker')
      ? maxMarker(ctx, y(s.dayMax), w, unitText(s.dayMax))
      : '';
  const dot = `<circle class="pn-halo" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="5"/><circle class="pn-dot" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3"/>`;
  const axis = `<div class="pn-axis"><span>${esc(timeLabel(from, s.windowMs, s.locale))}</span><span>${esc(timeLabel(s.now, s.windowMs, s.locale))}</span></div>`;
  const lineCss = styleToSvg(line, { stroke: lineColor });
  return `<div class="pn-spark" style="height:${SPARK_H}px"><svg viewBox="0 0 ${Math.round(w)} ${SPARK_H}" role="img" aria-label="Power over the last ${Math.round(s.windowMs / 60000)} minutes">${defs}${marker}${showArea ? `<path class="pn-area" fill="url(#pn-fill)" d="${areaPath(xy, SPARK_H - PAD.b, 'spline')}"/>` : ''}<path class="pn-line" style="${esc(lineCss)}" d="${linePath(xy, 'spline')}"/>${dot}</svg></div>${axis}`;
}

function maxMarker(ctx: CardContext, y: number, w: number, text: string): string {
  const style = ctx.style('max_marker');
  const css = styleToSvg(style, { stroke: 'rgb(var(--ml-text-rgb) / .5)' });
  const label = ctx.text('max_marker', `max ${text}`);
  return `<line class="pn-maxline" x1="${PAD.l}" x2="${w - PAD.r}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" style="${esc(css)}"/><text class="pn-maxtag" x="${w - PAD.r}" y="${(y - 4).toFixed(1)}">${label}</text>`;
}

const SWEEP = 75;
const START_DEG = 135;

/** The 270 degree ring gauge: a track, the level and a tick at the day's maximum. */
export function ringSvg(
  ctx: CardContext,
  fraction: number,
  dayFraction: number | null,
  level: string,
): string {
  const track = ctx.style('ring_track');
  const ring = ctx.style('ring');
  if (ring.visible === false) return '';
  const color = ring.color ? colorValue(ring.color) : level;
  const trackCss = track.visible === false ? 'display:none' : styleToSvg(track);
  const ringCss = styleToSvg(ring, { stroke: color });
  const tick = (() => {
    if (dayFraction === null || dayFraction <= 0) return '';
    const a = ((START_DEG + dayFraction * 270) * Math.PI) / 180;
    const c = (r: number) => `${(50 + r * Math.cos(a)).toFixed(1)}`;
    const s = (r: number) => `${(50 + r * Math.sin(a)).toFixed(1)}`;
    return `<line class="pn-ring-max" x1="${c(35)}" y1="${s(35)}" x2="${c(46)}" y2="${s(46)}"/>`;
  })();
  const dash = (f: number) => `${(f * SWEEP).toFixed(2)} 100`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="pn-ring-track" style="${esc(trackCss)}" cx="50" cy="50" r="40" pathLength="100" stroke-dasharray="${SWEEP} 100" transform="rotate(${START_DEG} 50 50)"/><circle class="pn-ring-fg" style="${esc(ringCss)}" cx="50" cy="50" r="40" pathLength="100" stroke-dasharray="${fraction > 0.004 ? dash(fraction) : '0 100'}" transform="rotate(${START_DEG} 50 50)"/>${tick}</svg>`;
}

export const wattText = (w: number, cfg: PowerNowConfig, locale?: string): string =>
  powerParts(w, cfg.unit, cfg.decimals, locale).text;
