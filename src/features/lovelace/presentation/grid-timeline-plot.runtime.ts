import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  defaultRange,
  rangeText,
  sameRange,
  segmentTip,
  windowOf,
  type Range,
} from '@/features/lovelace/domain/lovelace-grid-window.utils';
import { statePaint, stateWords } from '@/features/lovelace/domain/lovelace-grid-state.utils';
import {
  laneRects,
  liveSegments,
  statesPresent,
  type LiveState,
} from '@/features/lovelace/domain/lovelace-grid-segments.utils';
import {
  parseLanes,
  type Lane,
  type TimelineConfig,
  type TimelineSettings,
} from '@/features/lovelace/domain/lovelace-grid-timeline-config.utils';
import {
  axisMarkup,
  legendMarkup,
  overlayMarkup,
  timeAxis,
  trackMarkup,
  type LegendItem,
} from '@/features/lovelace/domain/lovelace-grid-timeline-svg.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { Segment } from '@/features/lovelace/domain/lovelace-series.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';

// The moving parts of the timeline (lane segments, grid and now marker, axis, legend, range text) as markup for the window now showing. The card paints them with the rest of its
// body and, while you drag or zoom, writes just these parts into the page.

export const NEUTRAL = 'rgb(var(--ml-text-rgb) / .17)';
const ACCENT = 'var(--ml-accent)';

export type LanePlot = { lane: Lane; segs: Segment[]; markup: string };
export type Plot = {
  lanes: LanePlot[];
  overlay: string;
  axis: string;
  legend: string;
  sub: string;
  zoomed: boolean;
};

export type PlotInput = {
  ctx: CardContext;
  cfg: TimelineConfig & { entities?: unknown };
  settings: TimelineSettings;
  range: Range;
  /** the segments of each entity as read from the history; null before the history has come */ segments: ReadonlyMap<
    string,
    Segment[]
  > | null;
  /** when the history starts, ms */ loadedFrom: number;
  /** px, of the plot */ plotW: number;
};

const textOf = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

export function buildPlot(i: PlotInput): Plot {
  const { ctx, cfg, settings: s, range, plotW } = i;
  const now = Date.now();
  const win = windowOf(range, now);
  const locale = ctx.env.locale;
  const cardColors = cfg.state_colors;
  const cardLabels = cfg.state_labels;
  const tips = ctx.style('tooltip').visible !== false;
  const wording = (entity: string, state: string, own?: string): string => {
    const st = ctx.st(entity);
    return (
      own ??
      textOf(cardLabels?.[state]) ??
      ((st && ctx.env.format?.({ ...st, state })) || stateWords(state))
    );
  };
  const lanes: LanePlot[] = parseLanes(cfg.entities).map((lane) => {
    const st = ctx.st(lane.entity);
    const live: LiveState | undefined = st
      ? { state: st.state, changedAt: st.last_changed ? Date.parse(st.last_changed) : null }
      : undefined;
    const segs = i.segments
      ? liveSegments(i.segments.get(lane.entity) ?? [], live, now, i.loadedFrom)
      : [];
    const style = ctx.style('segment', lane.entity);
    const active = style.color ? colorValue(style.color) : ACCENT;
    const radius =
      typeof style.radius === 'number'
        ? style.radius
        : s.rounded
          ? Math.min(s.radius, s.laneH / 2)
          : 0;
    const markup = trackMarkup({
      rects: laneRects(segs, win, plotW, s.mergeBelow),
      laneH: s.laneH,
      radius,
      widthPx: plotW,
      paint: (state) =>
        statePaint(state, { maps: [lane.stateColors, cardColors], active, neutral: NEUTRAL }),
      stateLabel: (state) => wording(lane.entity, state, lane.stateLabels?.[state]),
      tip: (seg, label) => segmentTip(seg, label, now, win.to - win.from, locale),
      style,
      showTips: tips,
    });
    return { lane, segs, markup };
  });
  const ticks = timeAxis(win, plotW, locale);
  const present = statesPresent(
    lanes.map((p) => p.segs.filter((x) => x.end > win.from && x.start < win.to)),
  );
  const legendItems: LegendItem[] = present.map((x) => {
    const owner = lanes.find((p) => p.segs.some((g) => g.state === x.state));
    return {
      label: wording(owner?.lane.entity ?? '', x.state),
      paint: statePaint(x.state, { maps: [cardColors], active: ACCENT, neutral: NEUTRAL }),
    };
  });
  return {
    lanes,
    overlay: overlayMarkup({
      ticks,
      nowPct: range.end === null ? 100 : null,
      grid: ctx.style('grid'),
      now: ctx.style('now'),
      nowAnim: ctx.anim('now'),
    }),
    axis: axisMarkup(ticks, ctx.style('axis')),
    legend:
      s.showLegend && ctx.visible('legend')
        ? legendMarkup(legendItems, ctx.at('legend', 'tl-legend'))
        : '',
    sub: esc(rangeText(range, win, s.period, locale)),
    zoomed: !sameRange(range, defaultRange(s.period)),
  };
}

const ICON_PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>';
const ICON_RESET =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5"/></svg>';

/** The zoom buttons: back to now (only while moved), zoom out, zoom in. */
export function controlsHtml(ctx: CardContext, zoomed: boolean): string {
  const btn = (z: string, label: string, svg: string, hidden = false): string =>
    `<button type="button" class="dc-btn tl-btn" data-zoom="${z}" aria-label="${label}" title="${label}"${hidden ? ' hidden' : ''}>${svg}</button>`;
  return `<div ${ctx.at('controls', 'tl-ctl')}>${btn('reset', 'Back to now', ICON_RESET, !zoomed)}${btn('out', 'Zoom out', ICON_MINUS)}${btn('in', 'Zoom in', ICON_PLUS)}</div>`;
}

export function laneHtml(
  ctx: CardContext,
  s: TimelineSettings,
  p: LanePlot,
  index: number,
  fresh: boolean,
): string {
  const id = p.lane.entity;
  const name = ctx.text('label', p.lane.name ?? ctx.name(id), id);
  const state = ctx.stateText(id);
  const icon = ctx.visible('icon', id) ? ctx.icon('icon', id, p.lane.icon) : '';
  const lane = ctx.style('lane', id);
  const radius = typeof lane.radius === 'number' ? lane.radius : s.radius;
  const track = `border-radius:${radius}px;height:${s.laneH}px;${lane.background ? `background:${colorValue(lane.background)};` : ''}${typeof lane.border === 'number' && lane.border > 0 ? `border:${lane.border}px solid ${colorValue(lane.border_color) || 'currentColor'};` : ''}${typeof lane.opacity === 'number' ? `opacity:${lane.opacity};` : ''}`;
  const label = ctx.visible('label', id)
    ? `<div ${ctx.at('label', 'tl-label', id)}>${icon}<span class="tl-name">${name}</span>${s.showState && state ? `<span class="tl-cur">${esc(state)}</span>` : ''}</div>`
    : '';
  if (lane.visible === false) return '';
  return `<div class="tl-lane" ${ctx.act('lane', id)} aria-label="${esc(`${p.lane.name ?? ctx.name(id)}: ${state}`)}">${label}<div class="tl-track" style="${esc(track)}"><svg class="tl-ts${fresh ? ' fresh' : ''}" data-lane="${esc(id)}" style="--i:${index}" height="${s.laneH}">${p.markup}</svg></div></div>`;
}
