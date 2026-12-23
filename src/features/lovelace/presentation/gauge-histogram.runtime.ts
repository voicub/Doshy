import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  computeBins,
  dayProfile,
  mean,
  median,
  sortedValues,
  stddev,
} from '@/features/lovelace/domain/lovelace-gauge-bins.utils';
import {
  histogramLayout,
  profileLayout,
  type Box,
  type HistogramLayout,
  type ProfileLayout,
} from '@/features/lovelace/domain/lovelace-gauge-histogram.utils';
import { displayNumber } from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import { zoneAt, type Zone } from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import type { Period } from '@/features/lovelace/domain/lovelace-series.utils';
import type { CardConfig } from '@/features/lovelace/presentation/doshy-base.element';
import type { SeriesSource } from '@/features/lovelace/presentation/gauge-history.runtime';
import type { Size } from '@/features/lovelace/presentation/gauge-spark-hover.runtime';
import { svgAt, widthOf } from '@/features/lovelace/presentation/gauge-svg.runtime';

// The drawing of the histogram card: the bars of a distribution with its markers, curve and cumulative line, and the 24 bars of a day profile, as SVG at the real pixel size.

export type HistogramConfig = CardConfig & {
  mode?: string;
  period?: Period;
  source?: SeriesSource;
  bin_mode?: string;
  bin_count?: number;
  bin_width?: number;
  min?: number;
  max?: number;
  convert?: string;
  scale?: number;
  offset?: number;
  unit?: string;
  decimals?: number;
  zones?: unknown;
  show_mean?: boolean;
  show_median?: boolean;
  show_extremes?: boolean;
  show_cumulative?: boolean;
  show_curve?: boolean;
  show_range?: boolean;
  zero_base?: boolean;
  show_axis?: boolean;
  show_grid?: boolean;
  show_values?: boolean;
  show_legend?: boolean;
  show_icon?: boolean;
  show_label?: boolean;
  chart_height?: number;
};

export type DrawContext = {
  ctx: CardContext;
  c: HistogramConfig;
  fmt: (v: number) => string;
  locale?: string;
  color: string;
  zones: Zone[];
};

const MEAN = 'var(--dc-accent2)';
const MEDIAN = '#ffb020';
const MIN_VALUE_BAR = 18;
const AXIS_CHAR_PX = 6.6;
const AXIS_GAP_PX = 6;

const line = (x1: number, y1: number, x2: number, y2: number): string =>
  `M${+x1.toFixed(1)} ${+y1.toFixed(1)}L${+x2.toFixed(1)} ${+y2.toFixed(1)}`;

function gridAndAxes(
  k: DrawContext,
  lay: HistogramLayout | ProfileLayout,
  xLabel: (v: number) => string,
  cum: HistogramLayout['cumTicks'],
): string {
  const { ctx, c } = k;
  const p = lay.plot;
  const grid =
    c.show_grid !== false && ctx.visible('grid')
      ? `<path ${svgAt(ctx, 'grid', 'hg-grid', 'rgb(var(--ml-text-rgb) / .1)')} d="${lay.yTicks.map((t) => line(p.x0, t.p, p.x1, t.p)).join('')}"/>`
      : '';
  if (c.show_axis === false || !ctx.visible('axis')) return grid;
  const ys = lay.yTicks
    .map(
      (t) =>
        `<text class="hg-ay" x="${p.x0 - 6}" y="${t.p + 3.5}">${esc(displayNumber(t.v, undefined, k.locale))}</text>`,
    )
    .join('');
  let free = -Infinity; // the right edge of the last label kept: a label that would touch it is dropped
  const xs = lay.xTicks
    .map((t) => ({ t, text: xLabel(t.v) }))
    .filter(({ t, text }) => {
      const half = (text.length * AXIS_CHAR_PX) / 2;
      if (t.p - half < free + AXIS_GAP_PX) return false;
      free = t.p + half;
      return true;
    })
    .map(({ t, text }) => `<text class="hg-ax" x="${t.p}" y="${p.y1 + 15}">${esc(text)}</text>`)
    .join('');
  const zs = cum
    .map((t) => `<text class="hg-az" x="${p.x1 + 6}" y="${t.p + 3.5}">${t.v}%</text>`)
    .join('');
  return `${grid}<g ${svgAt(ctx, 'axis', 'hg-axis', 'currentColor')}><line x1="${p.x0}" x2="${p.x1}" y1="${p.y1}" y2="${p.y1}" style="stroke:rgb(var(--ml-text-rgb) / .25)"/>${ys}${xs}${zs}</g>`;
}

export function drawHistogram(
  k: DrawContext,
  values: number[],
  box: Box,
  size: Size,
  tip: (title: string, ...lines: string[]) => string,
): { svg: string; legend: string } {
  const { ctx, c } = k;
  const sorted = sortedValues(values);
  const binned = computeBins(sorted, {
    count: c.bin_mode === 'count' ? (c.bin_count ?? 12) : undefined,
    width: c.bin_mode === 'width' ? c.bin_width : undefined,
    min: c.min,
    max: c.max,
  });
  const inRange = sorted.filter(
    (v) => (c.min === undefined || v >= c.min) && (c.max === undefined || v <= c.max),
  );
  const st = {
    mean: mean(inRange),
    median: median(inRange),
    min: inRange[0] ?? null,
    max: inRange[inRange.length - 1] ?? null,
    sd: stddev(inRange),
  };
  const lay = histogramLayout(binned, st, box, {
    curve: c.show_curve === true,
    cumulative: c.show_cumulative === true,
  });
  const rx = Math.min(8, ctx.style('bars').radius ?? 3);
  const bars = ctx.visible('bars')
    ? `<g ${svgAt(ctx, 'bars', 'hg-bars', k.color)}>${lay.bars
        .map((b) => {
          const zone = zoneAt(k.zones, (b.bin.from + b.bin.to) / 2);
          const pct = (b.bin.share * 100).toFixed(b.bin.share < 0.1 ? 1 : 0);
          return `<rect class="hg-bar" style="--i:${b.index}${zone ? `;--dc-c:${esc(zone.color)}` : ''}" x="${+b.x.toFixed(1)}" y="${+b.y.toFixed(1)}" width="${+b.w.toFixed(1)}" height="${+b.h.toFixed(1)}" rx="${Math.min(rx, b.w / 2)}" data-tip="${esc(tip(`${k.fmt(b.bin.from)} to ${k.fmt(b.bin.to)}`, `${b.bin.count} readings (${pct}%)`))}"/>`;
        })
        .join('')}</g>`
    : '';
  const counts =
    c.show_values === true && ctx.visible('values')
      ? `<g ${svgAt(ctx, 'values', 'hg-valg', 'currentColor')}>${lay.bars
          .filter((b) => b.bin.count > 0 && b.w >= MIN_VALUE_BAR)
          .map(
            (b) => `<text class="hg-val" x="${b.x + b.w / 2}" y="${b.y - 4}">${b.bin.count}</text>`,
          )
          .join('')}</g>`
      : '';
  const vline = (id: string, x: number | null, color: string, dashed: boolean) =>
    x !== null && ctx.visible(id)
      ? `<path ${svgAt(ctx, id, `hg-mark${dashed ? ' hg-dashed' : ''}`, color)} d="${line(x, lay.plot.y0, x, lay.plot.y1)}"/>`
      : '';
  const marks =
    (c.show_mean !== false ? vline('mean', lay.markers.mean, MEAN, false) : '') +
    (c.show_median !== false ? vline('median', lay.markers.median, MEDIAN, true) : '') +
    (c.show_extremes
      ? ['min', 'max']
          .map((m) =>
            lay.markers[m as 'min' | 'max'] !== null && ctx.visible('extremes')
              ? `<path ${svgAt(ctx, 'extremes', 'hg-ext', 'var(--dc-accent)')} d="${line(lay.markers[m as 'min' | 'max'] as number, lay.plot.y1 - 14, lay.markers[m as 'min' | 'max'] as number, lay.plot.y1)}"/>`
              : '',
          )
          .join('')
      : '');
  const curve =
    lay.curve && ctx.visible('curve')
      ? `<path ${svgAt(ctx, 'curve', 'hg-line', 'var(--dc-accent2)')} d="${lay.curve}" stroke-width="${widthOf(ctx, 'curve', 2)}"/>`
      : '';
  const cumul =
    lay.cumulative && ctx.visible('cumulative')
      ? `<path ${svgAt(ctx, 'cumulative', 'hg-line', MEDIAN)} d="${lay.cumulative}" stroke-width="${widthOf(ctx, 'cumulative', 2)}"/>`
      : '';
  const body =
    gridAndAxes(k, lay, (v) => displayNumber(v, undefined, k.locale), lay.cumTicks) +
    bars +
    counts +
    curve +
    cumul +
    marks;
  const chip = (name: string, v: number | null, color: string) =>
    v === null
      ? ''
      : `<span ${ctx.at('legend', 'hg-chip')} style="--hc:${color}"><i></i><b>${name}</b>${esc(k.fmt(v))}</span>`;
  const legend =
    c.show_legend !== false && ctx.visible('legend') && binned.total
      ? `<div class="hg-legend">${(c.show_mean !== false ? chip('Mean', st.mean, MEAN) : '') + (c.show_median !== false ? chip('Median', st.median, MEDIAN) : '') + (c.show_extremes ? chip('Min', st.min, 'var(--dc-accent)') + chip('Max', st.max, 'var(--dc-accent)') : '')}<span class="hg-chip"><b>${binned.total} readings</b></span></div>`
      : '';
  return { svg: binned.total ? wrapChart(body, size) : '', legend };
}

export function drawProfile(
  k: DrawContext,
  values: { t: number; v: number }[],
  box: Box,
  size: Size,
  tip: (title: string, ...lines: string[]) => string,
): { svg: string; legend: string } {
  const { ctx, c } = k;
  const pts = values.filter(
    (p) => (c.min === undefined || p.v >= c.min) && (c.max === undefined || p.v <= c.max),
  );
  const buckets = dayProfile(pts);
  const overall = mean(pts.map((p) => p.v));
  const lay = profileLayout(buckets, box, {
    zeroBase: c.zero_base !== false,
    range: c.show_range === true,
    mean: overall,
  });
  const now = new Date().getHours();
  const rx = Math.min(8, ctx.style('bars').radius ?? 3);
  const bars = lay.bars
    .map((b) => {
      const hot = b.hour === now && ctx.visible('bar_now');
      const hh = `${String(b.hour).padStart(2, '0')}:00`;
      const zone = b.mean === null ? undefined : zoneAt(k.zones, b.mean);
      const t =
        b.mean === null
          ? tip(hh, 'No readings')
          : tip(
              hh,
              `Average ${k.fmt(b.mean)}`,
              ...(b.min !== null && b.max !== null
                ? [`Range ${k.fmt(b.min)} to ${k.fmt(b.max)}`]
                : []),
              `${b.count} readings`,
            );
      const style = `--i:${b.hour}${zone ? `;--dc-c:${esc(zone.color)}` : ''}`;
      return b.mean === null
        ? ''
        : `<rect ${hot ? svgAt(ctx, 'bar_now', 'hg-bar', 'var(--dc-accent2)') : 'class="hg-bar"'} style="${style}" x="${+b.x.toFixed(1)}" y="${+b.y.toFixed(1)}" width="${+b.w.toFixed(1)}" height="${+b.h.toFixed(1)}" rx="${Math.min(rx, b.w / 2)}" data-tip="${esc(t)}"/>`;
    })
    .join('');
  const barGroup = ctx.visible('bars')
    ? `<g ${svgAt(ctx, 'bars', 'hg-bars', k.color)}>${bars}</g>`
    : '';
  const whiskers =
    c.show_range === true && ctx.visible('extremes')
      ? `<path ${svgAt(ctx, 'extremes', 'hg-ext', 'currentColor')} d="${lay.bars
          .filter((b) => b.yLo !== null && b.yHi !== null)
          .map((b) => line(b.x + b.w / 2, b.yHi as number, b.x + b.w / 2, b.yLo as number))
          .join('')}"/>`
      : '';
  const meanLine =
    lay.meanY !== null && c.show_mean !== false && ctx.visible('mean')
      ? `<path ${svgAt(ctx, 'mean', 'hg-mark hg-dashed', MEAN)} d="${line(lay.plot.x0, lay.meanY, lay.plot.x1, lay.meanY)}" stroke-width="1.4"/>`
      : '';
  const body = gridAndAxes(k, lay, (h) => `${h}h`, []) + barGroup + whiskers + meanLine;
  const legend =
    c.show_legend !== false && ctx.visible('legend') && overall !== null
      ? `<div class="hg-legend"><span ${ctx.at('legend', 'hg-chip')} style="--hc:${MEAN}"><i></i><b>Average</b>${esc(k.fmt(overall))}</span><span class="hg-chip"><b>${pts.length} readings</b></span></div>`
      : '';
  return { svg: pts.length ? wrapChart(body, size) : '', legend };
}

export function wrapChart(body: string, size: Size): string {
  return `<svg class="hg-svg" viewBox="0 0 ${size.w} ${size.h}" preserveAspectRatio="none" data-spark="chart" data-w="${size.w}" data-h="${size.h}">${body}</svg>`;
}
