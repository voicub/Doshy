import { SPARKLINE_SPEC } from '@/features/lovelace/domain/doshy-sparkline.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRows } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  gaugeReading,
  type GaugeConfig,
} from '@/features/lovelace/domain/lovelace-gauge-model.utils';
import { transformSeries } from '@/features/lovelace/domain/lovelace-gauge-read.utils';
import {
  pointText,
  sparkGeometry,
  type SparkMode,
} from '@/features/lovelace/domain/lovelace-gauge-trend.utils';
import {
  countDecimals,
  displayNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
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
import { SPARKLINE_CSS } from '@/features/lovelace/presentation/gauge-sparkline-css.constants';

type Row = { entity: string; name?: string; icon?: string; color?: string; unit?: string };
type Config = CardConfig &
  Pick<GaugeConfig, 'convert' | 'scale' | 'offset' | 'decimals' | 'animate_value'> & {
    variant?: string;
    columns?: number;
    mode?: string;
    period?: Period;
    source?: SeriesSource;
    graph_height?: number;
    show_icon?: boolean;
    show_label?: boolean;
    show_value?: boolean;
    show_last?: boolean;
    show_extremes?: boolean;
    smooth?: boolean;
    zero_base?: boolean;
  };

const REFRESH_MS = 5 * 60_000;
const PALETTE = [
  'var(--dc-accent)',
  'var(--dc-accent2)',
  '#ffb020',
  '#3ddc84',
  '#4aa8ff',
  '#ff5d5d',
];
const MODES = ['line', 'area', 'bars', 'dots'];
const WIDE_PX = 640;
const GAP = 10;
const MIN_TILE_PX = 104;
let counter = 0;

class DoshySparkline extends DoshyBase<Config> {
  static override spec = SPARKLINE_SPEC;
  private readonly uid = `p${++counter}`;
  private readonly loader = new SeriesLoader(() => this.requestPaint());
  private readonly sizes = new Map<string, Size>();
  private targets = new Map<string, HoverTarget>();

  constructor() {
    super();
    this.shell.addEventListener('pointermove', (e) => this.sparkMove(e as PointerEvent));
    this.shell.addEventListener('pointerdown', (e) => this.sparkMove(e as PointerEvent));
    this.shell.addEventListener('pointerleave', () => clearSparkHover(this.body));
  }

  protected override extraCss(): string {
    return SPARKLINE_CSS + SPARK_CSS;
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

  private rows(): Row[] {
    const list = entityRows<Row>(this.cfg.entities);
    return list.length ? list : this.cfg.entity ? [{ entity: this.cfg.entity }] : [];
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const rows = this.rows();
    if (!rows.length)
      return `<div class="dc-empty">Choose an entity, or list entities to show as tiles.</div>`;
    const locale = this.hassObj?.locale?.language ?? this.hassObj?.language;
    const period: Period = c.period ?? 'day';
    const mode = (MODES.includes(c.mode ?? 'area') ? (c.mode ?? 'area') : 'area') as SparkMode;
    const wall = c.variant === 'wall';
    const fits = Math.floor(((view.width || 360) - 24 + GAP) / (MIN_TILE_PX + GAP));
    const cols = Math.max(
      1,
      Math.min(
        6,
        fits,
        Math.floor(c.columns ?? (rows.length === 1 ? 1 : view.width >= WIDE_PX ? 3 : 2)),
      ),
    );
    this.loader.ensure(
      this.hassObj,
      { ids: rows.map((r) => r.entity), period, source: c.source ?? 'auto' },
      REFRESH_MS,
    );
    this.tipCss = ctx.css('tooltip');
    const gh = Math.max(20, Math.min(300, c.graph_height ?? 56));
    const tileW = Math.max(60, Math.floor(((view.width || 360) - 24 - GAP * (cols - 1)) / cols));
    const targets = new Map<string, HoverTarget>();
    const tiles = rows.map((row, i) => {
      const e = row.entity;
      const key = `r${i}`;
      const color = (row.color ? colorValue(row.color) : '') || PALETTE[i % PALETTE.length];
      const reading = gaugeReading(
        ctx,
        { convert: c.convert, scale: c.scale, offset: c.offset, unit: row.unit },
        e,
      );
      const dec = reading.value === null ? 0 : countDecimals(reading.value, c.decimals);
      const fmt = (v: number) =>
        `${displayNumber(v, countDecimals(v, c.decimals), locale)}${reading.unit ? ` ${reading.unit}` : ''}`;
      const base: SeriesPoint[] = transformSeries(this.loader.points(e), c);
      const live = reading.value !== null ? [...base, { t: Date.now(), v: reading.value }] : base;
      const size = this.sizes.get(key) ?? { w: tileW, h: wall ? 60 : gh };
      const geo = sparkGeometry(downsample(live, size.w), size.w, size.h, {
        mode,
        smooth: c.smooth !== false,
        zeroBase: c.zero_base === true,
        pad: 4,
      });
      targets.set(key, {
        geo,
        color,
        text: (k) => pointText(geo.marks[k].t, fmt(geo.marks[k].v), period, locale),
      });
      const graph =
        live.length > 1
          ? sparkSvg(ctx, {
              geo,
              w: size.w,
              h: size.h,
              mode,
              color,
              uid: `${this.uid}${i}`,
              key,
              showLast: c.show_last !== false,
              showMinMax: c.show_extremes === true,
              entityId: e,
              fmt,
            })
          : '';
      const valueNum =
        reading.value === null
          ? esc(reading.gone ? '--' : (reading.text ?? '--'))
          : c.animate_value === false
            ? esc(displayNumber(reading.value, dec, locale))
            : `<span data-count="${reading.value}" data-dec="${dec}" data-keep>${esc(displayNumber(reading.value, dec, locale))}</span>`;
      const unit =
        ctx.visible('unit', e) && reading.unit && reading.value !== null
          ? `<span ${ctx.at('unit', 'sl-unit', e)}>${esc(reading.unit)}</span>`
          : '';
      const icon =
        c.show_icon !== false && ctx.visible('icon', e) ? ctx.icon('icon', e, row.icon) : '';
      const label =
        c.show_label !== false && ctx.visible('label', e)
          ? `<span ${ctx.at('label', 'sl-label dc-ellipsis', e)}>${ctx.text('label', row.name ?? ctx.name(e), e)}</span>`
          : '';
      const value =
        c.show_value !== false && ctx.visible('value', e)
          ? `<div ${ctx.at('value', 'sl-val dc-value', e)}>${valueNum}${unit}</div>`
          : '';
      if (!ctx.visible('tile', e)) return '';
      return `<div ${ctx.at('tile', `sl-tile ${wall ? 'wall' : 'tile'}`, e, `--sc:${color}`)} ${ctx.act('tile', e)}><div class="sl-head">${icon}${label}</div>${value}<div class="sl-graph" style="${wall ? '' : `--gh:${gh}px`}">${graph}</div></div>`;
    });
    this.targets = targets;
    return `<div class="sl" style="--cols:${cols}">${tiles.join('')}</div>`;
  }
}

defineCard(DoshySparkline);
