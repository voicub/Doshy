import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { RING_METRICS, type MetricId } from '@/features/lovelace/domain/health.adapter';
import {
  metricsFor,
  type PersonView,
  type RingView,
  type SleepView,
  type StageView,
  type TileView,
} from '@/features/lovelace/domain/lovelace-health-model.utils';
import type { Variant } from '@/features/lovelace/domain/lovelace-health-config.utils';
import type { TrendView } from '@/features/lovelace/domain/lovelace-health-trend.utils';
import { styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { svgAt } from '@/features/lovelace/presentation/gauge-svg.runtime';

// The plates of doshy-health: rings, tiles, sleep and trends of ONE person, as HTML strings from the card's view model. Values arrive already withheld for a hidden person (see
// lovelace-health-model.utils); a hidden numeral is also never run through a user template, so a template cannot read a state back in. The card owns events.

type Cfg = Record<string, unknown>;

/** The ring colours: Atelier tokens first, mixes of them for the rest (a ring is never the only carrier of its number: the legend writes it). */
const RING_COLOR: Partial<Record<MetricId, string>> = {
  steps: 'var(--dc-accent)',
  active_energy: 'var(--dc-accent2)',
  exercise: 'color-mix(in srgb, var(--dc-accent) 55%, var(--dc-text))',
  stand_hours: 'color-mix(in srgb, var(--dc-accent2) 55%, var(--dc-text))',
  floors: 'color-mix(in srgb, var(--dc-accent2) 45%, var(--dc-text))',
  distance: 'color-mix(in srgb, var(--dc-accent2) 40%, var(--dc-accent))',
  sleep: 'color-mix(in srgb, var(--dc-accent) 70%, var(--dc-text))',
  water: 'color-mix(in srgb, var(--dc-accent2) 70%, var(--dc-text))',
};
const RING_IDS: readonly MetricId[] = RING_METRICS.map((r) => r.id);
const ringColor = (m: MetricId): string => RING_COLOR[m] ?? 'var(--dc-accent)';

const STAGE_COLOR: Record<StageView['key'], string> = {
  deep: 'var(--dc-accent)',
  core: 'color-mix(in srgb, var(--dc-accent) 45%, var(--dc-accent2))',
  rem: 'var(--dc-accent2)',
  awake: 'rgb(var(--ml-text-rgb) / .4)',
};

const on = (cfg: Cfg, key: string): boolean => cfg[key] !== false;
const px = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

/** `Steps, 7,412 of 8,000` for a screen reader; just the metric when the values are hidden. */
const ariaOf = (
  p: PersonView,
  r: { label: string; text: string; unit: string; goalText?: string },
): string =>
  p.hidden
    ? `${r.label}, hidden`
    : `${r.label}, ${r.text}${r.unit ? ` ${r.unit}` : ''}${r.goalText ? ` ${r.goalText}` : ''}`;

// ---- rings --------------------------------------------------------------------------------------------------------------------

const CENTER = 60;
const OUTER = 54;

function ringSvg(ctx: CardContext, p: PersonView): string {
  const n = p.rings.length;
  const thick = n <= 3 ? 8 : 6;
  const gap = n <= 3 ? 4 : 3;
  const shapes = p.rings.map((r, i) => {
    const radius = OUTER - i * (thick + gap);
    const id = `ring_${r.metric}`;
    if (!ctx.visible(id, r.entity) || radius <= thick) return '';
    const track = `<circle cx="${CENTER}" cy="${CENTER}" r="${radius}" class="hc-track" stroke-width="${thick}" style="${esc(styleToSvg(ctx.style('ring_track')))}"/>`;
    const arc = `<circle cx="${CENTER}" cy="${CENTER}" r="${radius}" pathLength="100" stroke-width="${thick}" ${svgAt(ctx, id, 'hc-arc', ringColor(r.metric), `--hc-off:${+(100 - r.progress * 100).toFixed(2)}`, r.entity)} data-key="${esc(r.metric)}"/>`;
    const drawn = r.progress > 0 ? arc : ''; // a zero arc would still leave the round cap of its start
    return ctx.visible('ring_track') ? track + drawn : drawn;
  });
  return `<svg viewBox="0 0 120 120" aria-hidden="true">${shapes.join('')}</svg>`;
}

/** Tap and hold on a metric open Home Assistant's details of the sensor, which show its values: not while the values are hidden. */
export const metricAct = (
  ctx: CardContext,
  hidden: boolean,
  element: string,
  entity: string,
): string => (hidden ? '' : ctx.act(element, entity));

function legendRow(ctx: CardContext, hidden: boolean, r: RingView): string {
  const e = r.entity;
  const unit =
    r.unit && ctx.visible('unit', e)
      ? `<span ${ctx.at('unit', 'hc-unit', e)}>${esc(r.unit)}</span>`
      : '';
  const goal =
    r.goalText && ctx.visible('goal', e)
      ? `<span ${ctx.at('goal', 'hc-goal', e)}>${esc(r.goalText)}</span>`
      : '';
  return `<div class="hc-lrow" ${metricAct(ctx, hidden, 'tile', e)} style="--dc-c:${ringColor(r.metric)}"><i class="hc-dot"></i><span ${ctx.at('label', 'hc-eye', e)}>${ctx.text('label', r.label, e)}</span><span class="hc-val"><span ${ctx.at('numeral', 'hc-num', e)}>${esc(r.text)}${unit}</span>${goal}</span></div>`;
}

export function ringsHtml(ctx: CardContext, cfg: Cfg, p: PersonView): string {
  const size = px(cfg.ring_size, 80, 240, 132);
  const first = p.rings[0];
  const core =
    first && p.rings.length <= 3 && ctx.visible('core', first.entity)
      ? `<div class="hc-core"><span ${ctx.at('core', 'hc-num', first.entity)}>${esc(first.text)}</span><span class="hc-eye">${esc(first.label)}</span></div>`
      : '';
  const label = p.rings.map((r) => ariaOf(p, r)).join('; ');
  const asked = Array.isArray(cfg.metrics) ? (cfg.metrics as MetricId[]) : [];
  const silent = metricsFor('rings', asked).flatMap((m) => {
    const t = p.byMetric[m];
    return t && !t.live && RING_IDS.includes(m) ? [t.label.toLowerCase()] : [];
  });
  const note = silent.length
    ? `<div class="hc-note">Not reporting: ${esc(silent.join(', '))}.</div>`
    : '';
  return `<div class="hc-rings"><div class="hc-ringbox" style="--hc-ring:${size}px" role="img" aria-label="${esc(label)}">${ringSvg(ctx, p)}${core}</div><div class="hc-legend">${p.rings.map((r) => legendRow(ctx, p.hidden, r)).join('')}${note}</div></div>`;
}

// ---- tiles --------------------------------------------------------------------------------------------------------------------

export function tileHtml(ctx: CardContext, p: PersonView, t: TileView): string {
  const e = t.entity;
  if (!ctx.visible('tile', e)) return '';
  const num = p.hidden ? esc(t.text) : ctx.text('numeral', t.text, e);
  const unit =
    t.unit && ctx.visible('unit', e)
      ? `<span ${ctx.at('unit', 'hc-unit', e)}>${esc(t.unit)}</span>`
      : '';
  const bar =
    t.progress !== undefined && ctx.visible('bar', e)
      ? `<div class="hc-bar" style="--hc-frac:${+t.progress.toFixed(3)}"><i ${svgAt(ctx, 'bar', '', 'var(--dc-accent)', '', e)}></i></div>`
      : '';
  const goal =
    t.goalText && ctx.visible('goal', e)
      ? `<span ${ctx.at('goal', 'hc-goal', e)}>${esc(t.goalText)}</span>`
      : '';
  const off = !t.live ? ' off' : t.stale ? ' stale' : '';
  const title = p.hidden
    ? ''
    : !t.live
      ? ' title="Not reporting"'
      : t.stale
        ? ' title="An older reading"'
        : '';
  return `<div ${ctx.at('tile', `hc-tile${off}`, e)} ${metricAct(ctx, p.hidden, 'tile', e)} data-hc-tile aria-label="${esc(ariaOf(p, t))}"${title}><span ${ctx.at('label', 'hc-eye', e)}>${ctx.text('label', t.label, e)}</span><div><span ${ctx.at('numeral', cx('hc-num', t.text.length > 6 && 'long'), e)}>${num}</span>${unit}</div>${bar}${goal}</div>`;
}

export function tilesHtml(ctx: CardContext, cfg: Cfg, p: PersonView, variant: Variant): string {
  const asked = Array.isArray(cfg.metrics) ? (cfg.metrics as MetricId[]) : [];
  const tiles = metricsFor(variant, asked).flatMap((m) => {
    const t = p.byMetric[m];
    return t ? [tileHtml(ctx, p, t)] : [];
  });
  return tiles.length ? `<div class="hc-tiles">${tiles.join('')}</div>` : '';
}

// ---- sleep --------------------------------------------------------------------------------------------------------------------

function stagesHtml(ctx: CardContext, s: SleepView): string {
  const total = s.stages.reduce((a, x) => a + x.minutes, 0);
  if (!total || !ctx.visible('stages')) return '';
  const segs = s.stages
    .map(
      (x) =>
        `<i class="hc-stage" style="--hc-w:${x.minutes};--dc-c:${STAGE_COLOR[x.key]}" data-tip="${esc(`${x.label}\n${x.text}`)}"></i>`,
    )
    .join('');
  const key = s.stages
    .map(
      (x) =>
        `<span style="--dc-c:${STAGE_COLOR[x.key]}"><i class="hc-dot"></i>${esc(x.label)} ${esc(x.text)}</span>`,
    )
    .join('');
  return `<div ${ctx.at('stages', 'hc-stages')} role="img" aria-label="${esc(`Sleep stages: ${s.stages.map((x) => `${x.label} ${x.text}`).join(', ')}`)}">${segs}</div><div class="hc-stagekey">${key}</div>`;
}

function weekHtml(ctx: CardContext, week: TrendView | undefined): string {
  if (!week || !week.days || !ctx.visible('bars')) return '';
  const cols = week.bars
    .map(
      (b) =>
        `<div class="hc-col${b.today ? ' today' : ''}"${b.has ? ` data-tip="${esc(`${new Date(b.day).toLocaleDateString(undefined, { weekday: 'long' })}\n${b.text}`)}"` : ''}><i ${svgAt(ctx, 'bars', '', 'var(--dc-accent)', `--hc-frac:${+b.frac.toFixed(3)}`)}></i><span>${week.bars.length <= 7 ? esc(b.label) : ''}</span></div>`,
    )
    .join('');
  return `<div class="hc-week" role="img" aria-label="${esc(`Sleep over the last ${week.days} nights: average ${week.avg}`)}">${cols}</div><div class="hc-note">Average ${esc(week.avg)} over ${week.days} nights</div>`;
}

export function sleepHtml(
  ctx: CardContext,
  p: PersonView,
  week: TrendView | undefined,
  goal: string | undefined,
): string {
  const s = p.sleep;
  const unit = (v: string): string => `<span class="hc-num">${esc(v)}</span>`;
  if (!s) {
    const found = p.byMetric.sleep;
    return found
      ? `<div class="hc-sleep"><div class="hc-sleephead"><span class="hc-eye">Last night</span>${unit(p.hidden ? found.text : '-')}</div></div>`
      : '';
  }
  const goalSpan =
    goal && ctx.visible('goal') ? `<span ${ctx.at('goal', 'hc-goal')}>${esc(goal)}</span>` : '';
  const times = [
    s.start ? `Bedtime ${s.start}` : '',
    s.end ? `woke ${s.end}` : '',
    s.inBed ? `in bed ${s.inBed}` : '',
    s.score ? `score ${s.score}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const note = times
    ? `<div class="hc-note">${esc(times.charAt(0).toUpperCase() + times.slice(1))}</div>`
    : '';
  return `<div class="hc-sleep" ${s.entity ? metricAct(ctx, p.hidden, 'tile', s.entity) : ''}><div class="hc-sleephead"><span class="hc-eye">Last night</span><span ${ctx.at('numeral', 'hc-num', s.entity)}>${esc(s.asleep)}</span>${goalSpan}</div>${stagesHtml(ctx, s)}${note}${weekHtml(ctx, week)}</div>`;
}

// ---- trends -------------------------------------------------------------------------------------------------------------------

function plotSvg(ctx: CardContext, t: TrendView): string {
  const e = t.entity;
  const goal =
    t.goalY !== null
      ? `<line class="hc-goalline" x1="0" x2="${t.w}" y1="${+t.goalY.toFixed(1)}" y2="${+t.goalY.toFixed(1)}"/>`
      : '';
  let body: string;
  if (t.kind === 'bars')
    body = ctx.visible('bars', e)
      ? `<g class="hc-bars" ${svgAt(ctx, 'bars', '', 'var(--dc-accent)', '', e)}>${t.bars
          .filter((b) => b.has)
          .map(
            (b) =>
              `<rect x="${+b.x.toFixed(1)}" y="${+b.y.toFixed(1)}" width="${+b.w.toFixed(1)}" height="${+b.h.toFixed(1)}" rx="2"${b.today ? ' style="fill-opacity:1"' : ''} data-tip="${esc(`${new Date(b.day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}\n${b.text}`)}"/>`,
          )
          .join('')}</g>`
      : '';
  else
    body =
      (t.area && ctx.visible('area', e)
        ? `<path ${svgAt(ctx, 'area', 'hc-area', 'var(--dc-accent)', '', e)} d="${t.area}"/>`
        : '') +
      (t.line && ctx.visible('line', e)
        ? `<path ${svgAt(ctx, 'line', 'hc-line', 'var(--dc-accent)', '', e)} d="${t.line}"/>`
        : '');
  return `<svg viewBox="0 0 ${t.w} ${t.h}" preserveAspectRatio="none" aria-hidden="true">${goal}${body}</svg>`;
}

function trendPlate(ctx: CardContext, p: PersonView, t: TrendView, period: string): string {
  const e = t.entity;
  const now = p.byMetric[t.metric];
  const streak =
    t.streak && t.streak.current >= 2
      ? `<span>Goal met ${t.streak.current} days in a row</span>`
      : '';
  const foot = t.days
    ? `<div class="hc-trendfoot"><span>Average ${esc(t.avg)}</span><span>Range ${esc(t.lo)} to ${esc(t.hi)}</span>${streak}</div>`
    : `<div class="hc-trendfoot"><span>No readings in the ${esc(period)} yet.</span></div>`;
  const days =
    t.kind === 'bars' && t.bars.length <= 7
      ? `<div class="hc-daylabels" style="--n:${t.bars.length}">${t.bars.map((b) => `<span>${esc(b.label)}</span>`).join('')}</div>`
      : '';
  return `<div ${ctx.at('trend', 'hc-trend', e)} ${metricAct(ctx, p.hidden, 'trend', e)}><div class="hc-trendhead"><span ${ctx.at('label', 'hc-eye', e)}>${ctx.text('label', t.label, e)}</span><span ${ctx.at('numeral', 'hc-num', e)}>${esc(now?.text ?? '-')}${now?.unit ? `<span class="hc-unit">${esc(now.unit)}</span>` : ''}</span></div><div class="hc-graph">${plotSvg(ctx, t)}</div>${days}${foot}</div>`;
}

export function trendsHtml(
  ctx: CardContext,
  cfg: Cfg,
  p: PersonView,
  trends: Readonly<Record<string, TrendView>>,
  status: 'loading' | 'ready' | 'failed',
): string {
  if (p.hidden) return '';
  const asked = Array.isArray(cfg.metrics) ? (cfg.metrics as MetricId[]) : [];
  const ids = metricsFor('trend', asked).filter((m) => p.byMetric[m]);
  if (!ids.length) return '';
  const period = cfg.period === 'month' ? '30 days' : '7 days';
  const gh = px(cfg.graph_height, 40, 200, 64);
  const plates = ids.map((m) => {
    const t = trends[`${p.id}|${m}`];
    return t ? trendPlate(ctx, p, t, period) : '';
  });
  const note =
    status === 'failed'
      ? '<div class="hc-note">The history could not be read. Is the recorder on?</div>'
      : status === 'loading'
        ? '<div class="hc-note">Reading the history...</div>'
        : '';
  return `<div class="hc-trends" style="--hc-gh:${gh}px">${plates.join('')}</div>${note}`;
}

export { on, px };
