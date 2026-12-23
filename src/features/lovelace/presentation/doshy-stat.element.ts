import { STAT_SPEC } from '@/features/lovelace/domain/doshy-stat.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  describeDelta,
  type DeltaFormat,
} from '@/features/lovelace/domain/lovelace-gauge-delta.utils';
import {
  gaugeReading,
  type GaugeConfig,
} from '@/features/lovelace/domain/lovelace-gauge-model.utils';
import { transformSeries } from '@/features/lovelace/domain/lovelace-gauge-read.utils';
import {
  pointText,
  sparkGeometry,
  summarize,
  valueAround,
  type SparkMode,
} from '@/features/lovelace/domain/lovelace-gauge-trend.utils';
import {
  countDecimals,
  displayNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import {
  parseThresholds,
  thresholdAt,
} from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { downsample, type Period } from '@/features/lovelace/domain/lovelace-series.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import {
  SeriesLoader,
  type SeriesSource,
} from '@/features/lovelace/presentation/gauge-history.runtime';
import {
  clearSparkHover,
  hoverSpark,
  measureSparks,
  type HoverTarget,
  type Size,
} from '@/features/lovelace/presentation/gauge-spark-hover.runtime';
import { SPARK_CSS, sparkSvg } from '@/features/lovelace/presentation/gauge-spark.runtime';
import { STAT_CSS } from '@/features/lovelace/presentation/gauge-stat-css.constants';

type Config = CardConfig &
  GaugeConfig & {
    layout?: string;
    graph?: string;
    period?: Period;
    source?: SeriesSource;
    delta?: string;
    delta_format?: DeltaFormat;
    delta_good?: 'good' | 'bad' | 'neutral';
    chips?: string[];
    thresholds?: unknown;
    threshold_targets?: string[];
    show_icon?: boolean;
    show_last?: boolean;
    show_extremes?: boolean;
    smooth?: boolean;
  };

const REFRESH_MS = 5 * 60_000;
const NARROW_PX = 340;
const FLOW_GRAPH_PX = 56;
const HERO_MAX_PX = 62;
const HERO_DIVISOR = 5.6;
const DEFAULT_TARGETS = ['value', 'icon', 'graph'];
const VS: Record<string, string> = {
  hour: 'vs an hour ago',
  day: 'vs 24 h ago',
  week: 'vs 7 days ago',
  month: 'vs 30 days ago',
};
const GRAPH_MODES: readonly string[] = ['line', 'area', 'bars', 'dots'];
let counter = 0;

class DoshyStat extends DoshyBase<Config> {
  static override spec = STAT_SPEC;
  private readonly uid = `s${++counter}`;
  private readonly loader = new SeriesLoader(() => this.requestPaint());
  private readonly sizes = new Map<string, Size>();
  private targets = new Map<string, HoverTarget>();

  constructor() {
    super();
    this.shell.addEventListener('pointermove', (e) => this.sparkMove(e as PointerEvent));
    this.shell.addEventListener('pointerleave', () => clearSparkHover(this.body));
  }

  protected override extraCss(): string {
    return STAT_CSS + SPARK_CSS;
  }

  private sparkMove(e: PointerEvent): void {
    if ((e.target as Element | null)?.closest('[data-tip]')) return;
    const hit = hoverSpark(e, this.targets);
    if (!hit) return;
    const probe = document.createElement('div');
    probe.dataset.tip = hit.text;
    if (hit.color) probe.dataset.tipColor = hit.color;
    this.showTip(probe, e.clientX, e.clientY);
  }

  protected override afterPaint(): void {
    if (measureSparks(this.body, this.sizes)) this.requestPaint();
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const asked = ['vertical', 'horizontal', 'wide', 'hero'].includes(c.layout ?? '')
      ? (c.layout as string)
      : 'vertical';
    const layout =
      view.width > 0 && view.width < NARROW_PX && (asked === 'wide' || asked === 'horizontal')
        ? 'vertical'
        : asked;
    const locale = this.hassObj?.locale?.language ?? this.hassObj?.language;
    const reading = gaugeReading(ctx, c);
    const period: Period = c.period ?? 'day';
    const mode: SparkMode | '' = GRAPH_MODES.includes(c.graph ?? 'area')
      ? ((c.graph ?? 'area') as SparkMode)
      : '';
    const delta = c.delta === 'previous' || c.delta === 'average' ? c.delta : '';
    const chips = Array.isArray(c.chips) ? c.chips : [];
    if (c.entity && (mode || delta || chips.length))
      this.loader.ensure(
        this.hassObj,
        { ids: [c.entity], period, source: c.source ?? 'auto' },
        REFRESH_MS,
      );
    const base: SeriesPoint[] = c.entity ? transformSeries(this.loader.points(c.entity), c) : [];
    const live = reading.value !== null ? [...base, { t: Date.now(), v: reading.value }] : base;
    const thr = thresholdAt(parseThresholds(c.thresholds), reading.value);
    const targets =
      Array.isArray(c.threshold_targets) && c.threshold_targets.length
        ? c.threshold_targets
        : DEFAULT_TARGETS;
    const tone = (what: string) =>
      thr?.color && targets.includes(what) ? colorValue(thr.color) : '';
    const accent = tone('graph') || 'var(--dc-accent)';
    const dec = reading.value === null ? 0 : countDecimals(reading.value, c.decimals);
    const fmt = (v: number) =>
      `${displayNumber(v, countDecimals(v, c.decimals), locale)}${reading.unit ? ` ${reading.unit}` : ''}`;

    this.tipCss = ctx.css('tooltip');
    const valueStyle = ctx.style('value');
    const valueTone = !valueStyle.color ? tone('value') : '';
    const valueNum =
      reading.value === null
        ? esc(reading.gone ? '--' : (reading.text ?? '--'))
        : c.animate_value === false
          ? esc(displayNumber(reading.value, dec, locale))
          : `<span data-count="${reading.value}" data-dec="${dec}" data-keep>${esc(displayNumber(reading.value, dec, locale))}</span>`;
    const override = valueStyle.text !== undefined ? ctx.text('value', '') : undefined;
    const unit =
      ctx.visible('unit') && reading.unit && reading.value !== null
        ? `<span ${ctx.at('unit', 'st-unit')}>${esc(ctx.render(ctx.style('unit').text ?? reading.unit))}</span>`
        : '';
    const value = ctx.visible('value')
      ? `<span ${ctx.at('value', cx('st-val dc-value', reading.value === null && !reading.gone && 'txt'), undefined, valueTone ? `color:${valueTone}` : '')}>${override ?? valueNum}${override === undefined ? unit : ''}</span>`
      : '';

    let deltaHtml = '';
    if (delta && reading.value !== null && base.length > 1 && ctx.visible('delta')) {
      const prev =
        delta === 'previous'
          ? valueAround(base, this.loader.range.from)
          : (summarize(base)?.avg ?? null);
      const d = describeDelta(reading.value, prev, {
        format: c.delta_format,
        rise: c.delta_good,
        decimals: c.decimals ?? 1,
        locale,
      });
      if (d) {
        const arrow =
          d.direction === 'up'
            ? 'mdi:arrow-up'
            : d.direction === 'down'
              ? 'mdi:arrow-down'
              : 'mdi:minus';
        const dTone = !ctx.style('delta').color ? tone('delta') : '';
        deltaHtml = `<span ${ctx.at('delta', cx('st-delta', d.tone), undefined, dTone ? `--tc:${dTone}` : '')} data-tip="${esc(`${delta === 'previous' ? 'Before' : 'Average'}\n${prev === null ? '' : fmt(prev)}`)}"><span class="dc-icon"><ha-icon icon="${arrow}"></ha-icon></span>${esc(d.text)}<small>${esc(delta === 'previous' ? (VS[period] ?? '') : 'vs average')}</small></span>`;
      }
    }

    const sum = summarize(base);
    const chipHtml =
      sum && chips.length && ctx.visible('chip')
        ? `<div class="st-chips">${chips
            .filter((k) => k === 'min' || k === 'max' || k === 'avg')
            .map(
              (k) =>
                `<span ${ctx.at('chip', 'st-chip')}><b>${k === 'avg' ? 'Avg' : k === 'min' ? 'Min' : 'Max'}</b>${esc(fmt(sum[k]))}</span>`,
            )
            .join('')}</div>`
        : '';

    const showGraph = !!mode && ctx.visible('graph');
    const bg = layout === 'hero';
    const flow = layout === 'vertical';
    const est: Size =
      layout === 'wide'
        ? { w: Math.round(view.width * 0.48), h: 72 }
        : layout === 'horizontal'
          ? { w: Math.round(view.width * 0.34), h: 52 }
          : flow
            ? { w: Math.round(view.width), h: FLOW_GRAPH_PX }
            : { w: Math.round(view.width), h: Math.round((view.height || 150) * 0.62) };
    const size = this.sizes.get('main') ?? est;
    const pts = downsample(live, size.w);
    const geo = sparkGeometry(pts, size.w, size.h, {
      mode: mode || 'line',
      smooth: c.smooth !== false,
      pad: bg || flow ? 4 : 3,
    });
    this.targets = new Map([
      [
        'main',
        {
          geo,
          color: accent,
          text: (i) => pointText(geo.marks[i].t, fmt(geo.marks[i].v), period, locale),
        },
      ],
    ]);
    const graph =
      showGraph && live.length > 1
        ? sparkSvg(ctx, {
            geo,
            w: size.w,
            h: size.h,
            mode: mode as SparkMode,
            color: accent,
            uid: this.uid,
            key: 'main',
            showLast: c.show_last !== false,
            showMinMax: c.show_extremes === true,
            fmt,
          })
        : '';
    const graphBox = graph
      ? `<div ${ctx.at('graph', bg ? 'st-bg' : flow ? 'st-flow' : 'st-side')}>${graph}</div>`
      : '';

    const iconTone = tone('icon');
    const icon =
      c.show_icon !== false && ctx.visible('icon') ? ctx.icon('icon', undefined, thr?.icon) : '';
    const iconBox =
      layout === 'horizontal' && icon
        ? `<div class="st-ic" style="--sc:${iconTone || 'var(--dc-accent)'}">${icon}</div>`
        : '';
    const label =
      c.show_label !== false && ctx.visible('label')
        ? `<span ${ctx.at('label', 'st-label dc-ellipsis')}>${ctx.text('label', c.label ?? ctx.name())}</span>`
        : '';
    const head =
      label || (icon && layout !== 'horizontal')
        ? `<div class="st-head" style="${iconTone ? `--dc-accent:${iconTone}` : ''}">${layout === 'horizontal' ? '' : icon}${label}</div>`
        : '';
    const sec =
      c.secondary && ctx.visible('secondary')
        ? `<div ${ctx.at('secondary', 'st-sec')}>${ctx.text('secondary', c.secondary)}</div>`
        : '';
    const main = `<div class="st-main">${head}<div class="st-num">${value}${deltaHtml}</div>${sec}${chipHtml}</div>`;
    return `<div class="st ${layout}" style="--sc:${accent};--hero:${Math.round(Math.min(HERO_MAX_PX, (view.width || 360) / HERO_DIVISOR))}px" ${ctx.act('value')}>${bg ? graphBox : ''}${iconBox}${main}${bg ? '' : graphBox}</div>`;
  }
}

defineCard(DoshyStat);
