import type { ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';
import { timeLabel, timeTicks } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { Win } from '@/features/lovelace/domain/lovelace-grid-window.utils';
import type { StatePaint } from '@/features/lovelace/domain/lovelace-grid-state.utils';
import type { SegmentRect } from '@/features/lovelace/domain/lovelace-grid-segments.utils';
import type { Segment } from '@/features/lovelace/domain/lovelace-series.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';

// The timeline as markup: the segments of a lane, the grid and the now marker, the time axis, the legend. Positions along time are PERCENTS of the plot (SVG accepts them), so the
// markup does not depend on the pixel width and stays right while the card resizes. Pure string building; every dynamic value is escaped.

export const HATCH_ID = 'tl-hatch';
const TWO_DAYS = 2 * 86_400_000;
const TWO_WEEKS = 14 * 86_400_000;
const TICK_PX = 76;
const MIN_TICKS = 2;
const MAX_TICKS = 10;
const EDGE_PCT = 4;
const LABEL_CHAR_PX = 6.6;
const LABEL_GAP_PX = 6;
const TINY_PX = 2;
export const MAX_LEGEND = 10;

const pct = (v: number): number => Math.round(v * 1000) / 1000;

/** The pattern the hatched (unavailable) segments use: one small SVG kept in the card, referenced by id from the lane SVGs. */
export const HATCH_DEFS = `<svg class="tl-defs" width="0" height="0" aria-hidden="true"><defs><pattern id="${HATCH_ID}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" class="tl-hbg"/><line x1="0" y1="0" x2="0" y2="7" stroke-width="2.4" class="tl-hl"/></pattern></defs></svg>`;

export type Tick = { t: number; pct: number; label: string };

function tickLabel(t: number, spanMs: number, locale?: string): string {
  if (spanMs > TWO_DAYS && spanMs <= TWO_WEEKS) {
    try {
      return new Date(t).toLocaleDateString(locale, { weekday: 'short', day: 'numeric' });
    } catch {
      return timeLabel(t, spanMs, locale);
    }
  }
  return timeLabel(t, spanMs, locale);
}

/** Round clock ticks across the window, about one per 76 px, as percents with their labels. */
export function timeAxis(win: Win, widthPx: number, locale?: string): Tick[] {
  const span = win.to - win.from;
  const count = Math.min(MAX_TICKS, Math.max(MIN_TICKS, Math.floor(widthPx / TICK_PX)));
  let free = -Infinity; // the right edge of the last label kept: a label that would touch it is dropped
  return timeTicks(win.from, win.to, count)
    .map((t) => ({
      t,
      pct: pct(((t - win.from) / span) * 100),
      label: tickLabel(t, span, locale),
    }))
    .filter((tick) => {
      const x = (tick.pct / 100) * widthPx;
      const w = tick.label.length * LABEL_CHAR_PX;
      const left = tick.pct < EDGE_PCT ? x : tick.pct > 100 - EDGE_PCT ? x - w : x - w / 2;
      if (left < free + LABEL_GAP_PX) return false;
      free = left + w;
      return true;
    });
}

export type TrackInput = {
  rects: readonly SegmentRect[];
  laneH: number;
  /** px, of the segments (0 for flat ones) */ radius: number;
  widthPx: number;
  paint: (state: string) => StatePaint;
  stateLabel: (state: string) => string;
  tip: (seg: Segment, label: string) => string;
  style: ElementStyle;
  showTips: boolean;
};

/** The segments of one lane: a rect each, coloured by state, with its tooltip. */
export function trackMarkup(i: TrackInput): string {
  const s = i.style;
  const opacity =
    typeof s.opacity === 'number' ? `opacity:${Math.min(1, Math.max(0, s.opacity))};` : '';
  const border =
    typeof s.border === 'number' && s.border > 0
      ? `stroke:${colorValue(s.border_color) || 'currentColor'};stroke-width:${Math.min(6, s.border)};`
      : '';
  const glow = typeof s.glow === 'number' && s.glow > 0 ? Math.round(s.glow * 0.12) : 0;
  if (s.visible === false) return '';
  return i.rects
    .map((r) => {
      const label = i.stateLabel(r.seg.state);
      const p = i.paint(r.seg.state);
      const fill = p.hatched ? `url(#${HATCH_ID})` : p.fill;
      const tiny =
        (r.w / 100) * i.widthPx < TINY_PX && !p.hatched ? `stroke:${p.fill};stroke-width:1.2;` : '';
      const halo = glow && !p.hatched ? `filter:drop-shadow(0 0 ${glow}px ${p.fill});` : '';
      const tip = i.showTips
        ? ` data-tip="${esc(i.tip(r.seg, label))}" data-tip-color="${esc(p.hatched ? 'currentColor' : p.fill)}"`
        : '';
      return `<rect class="tl-s${p.hatched ? ' ha' : ''}" x="${pct(r.x)}%" y="0" width="${pct(r.w)}%" height="${i.laneH}" rx="${i.radius}" style="fill:${fill};${opacity}${border}${tiny}${halo}"${tip}/>`;
    })
    .join('');
}

export type OverlayInput = {
  ticks: readonly Tick[];
  nowPct: number | null;
  grid: ElementStyle;
  now: ElementStyle;
  /** the animation class of the now marker, or '' */ nowAnim: string;
};

/** The vertical grid lines at the ticks and the now marker, over every lane (the SVG fills the plot). */
export function overlayMarkup(i: OverlayInput): string {
  const lines =
    i.grid.visible === false
      ? ''
      : i.ticks
          .map(
            (t) =>
              `<line class="tl-g" x1="${t.pct}%" x2="${t.pct}%" y1="0" y2="100%" style="${styleToSvg(i.grid)}"/>`,
          )
          .join('');
  const now =
    i.now.visible === false || i.nowPct === null
      ? ''
      : `<g class="tl-now ${i.nowAnim}" style="${styleToSvg(i.now)}"><line x1="${pct(i.nowPct)}%" x2="${pct(i.nowPct)}%" y1="0" y2="100%"/><circle cx="${pct(i.nowPct)}%" cy="3" r="3.5"/></g>`;
  return lines + now;
}

/** The time axis labels under the lanes. The first and last label lean inwards so they stay inside the card. */
export function axisMarkup(ticks: readonly Tick[], style: ElementStyle): string {
  if (style.visible === false) return '';
  return ticks
    .map((t) => {
      const anchor = t.pct < EDGE_PCT ? 'start' : t.pct > 100 - EDGE_PCT ? 'end' : 'middle';
      return `<text class="tl-t" x="${t.pct}%" y="12" text-anchor="${anchor}" style="${styleToSvg(style)}">${esc(t.label)}</text>`;
    })
    .join('');
}

export type LegendItem = { label: string; paint: StatePaint };

/** The legend chips: a colour dot (hatched for unavailable) and the state in words, at most MAX_LEGEND, with a `+N` for the rest. */
export function legendMarkup(items: readonly LegendItem[], attrs: string): string {
  if (!items.length) return '';
  const shown = items.slice(0, MAX_LEGEND);
  const chips = shown
    .map(
      (x) =>
        `<span class="tl-lg"><i class="${x.paint.hatched ? 'ha' : ''}" style="--c:${esc(x.paint.fill)}"></i>${esc(x.label)}</span>`,
    )
    .join('');
  const more =
    items.length > MAX_LEGEND
      ? `<span class="tl-lg more">+${items.length - MAX_LEGEND}</span>`
      : '';
  return `<div ${attrs}>${chips}${more}</div>`;
}
