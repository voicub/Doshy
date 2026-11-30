import { HISTOGRAM_SPEC } from '@/features/lovelace/domain/doshy-histogram.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { Box } from '@/features/lovelace/domain/lovelace-gauge-histogram.utils';
import { transformSeries } from '@/features/lovelace/domain/lovelace-gauge-read.utils';
import {
  convertValue,
  countDecimals,
  displayNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import { parseZones } from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import type { Period } from '@/features/lovelace/domain/lovelace-series.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import { DoshyBase, type View } from '@/features/lovelace/presentation/doshy-base.element';
import { HISTOGRAM_CSS } from '@/features/lovelace/presentation/gauge-histogram-css.constants';
import { SeriesLoader } from '@/features/lovelace/presentation/gauge-history.runtime';
import {
  measureSparks,
  type Size,
} from '@/features/lovelace/presentation/gauge-spark-hover.runtime';
import {
  drawHistogram,
  drawProfile,
  type DrawContext,
  type HistogramConfig,
} from '@/features/lovelace/presentation/gauge-histogram.runtime';

const REFRESH_MS = 5 * 60_000;
const LONG: Period[] = ['week', 'month', 'year'];
const AXIS_LEFT = 38;
const AXIS_RIGHT = 38;
const PAD = 8;

class DoshyHistogram extends DoshyBase<HistogramConfig> {
  static override spec = HISTOGRAM_SPEC;
  private readonly loader = new SeriesLoader(() => this.requestPaint());
  private readonly sizes = new Map<string, Size>();

  protected override extraCss(): string {
    return HISTOGRAM_CSS;
  }

  protected override afterPaint(): void {
    if (measureSparks(this.body, this.sizes)) this.requestPaint();
  }

  private unit(ctx: CardContext): string {
    const c = this.cfg;
    return c.unit ?? convertValue(0, c.convert, unitOf(ctx.st())).unit;
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const id = c.entity as string;
    const profile = c.mode === 'day_profile';
    const period: Period = c.period ?? (profile ? 'week' : 'day');
    const locale = this.hassObj?.locale?.language ?? this.hassObj?.language;
    this.loader.ensure(
      this.hassObj,
      {
        ids: [id],
        period,
        source: c.source ?? 'auto',
        statPeriod: profile && LONG.includes(period) ? 'hour' : undefined,
      },
      REFRESH_MS,
    );
    this.tipCss = ctx.css('tooltip');
    const unit = this.unit(ctx);
    const fmt = (v: number): string =>
      `${displayNumber(v, c.decimals ?? countDecimals(v, undefined), locale)}${unit ? ` ${unit}` : ''}`;
    const tip = (title: string, ...lines: string[]): string => [title, ...lines].join('\n');
    const pts = transformSeries(this.loader.points(id), c);
    const h = Math.max(80, Math.min(600, c.chart_height ?? 180));
    const size = this.sizes.get('chart') ?? {
      w: Math.max(120, Math.round((view.width || 340) - 24)),
      h,
    };
    const axis = c.show_axis !== false;
    const box: Box = {
      w: size.w,
      h: size.h,
      l: axis ? AXIS_LEFT : PAD,
      r: axis ? (c.show_cumulative && !profile ? AXIS_RIGHT : PAD) : PAD,
      t: 14,
      b: axis ? 24 : PAD,
    };
    const range = pts.length
      ? { lo: Math.min(...pts.map((p) => p.v)), hi: Math.max(...pts.map((p) => p.v)) }
      : { lo: 0, hi: 1 };
    const cleanZones = parseZones(c.zones, range.lo - 1, range.hi + 1).flatMap((z) => {
      const color = colorValue(z.color);
      return color ? [{ ...z, color }] : [];
    });
    const k: DrawContext = { ctx, c, fmt, locale, color: 'var(--dc-accent)', zones: cleanZones };
    const out = !pts.length
      ? { svg: '', legend: '' }
      : profile
        ? drawProfile(k, pts, box, size, tip)
        : drawHistogram(
            k,
            pts.map((p) => p.v),
            box,
            size,
            tip,
          );
    const note = out.svg
      ? ''
      : `<div class="dc-empty">${esc(this.loader.failed ? 'The history could not be read.' : this.loader.ready ? 'No readings in this period.' : 'Loading the history...')}</div>`;
    const icon = c.show_icon !== false && ctx.visible('icon') ? ctx.icon('icon') : '';
    const title =
      c.show_label !== false && ctx.visible('label')
        ? `<span ${ctx.at('label', 'hg-title dc-ellipsis')}>${ctx.text('label', ctx.name())}</span>`
        : '';
    const head = icon || title ? `<div class="hg-head">${icon}${title}</div>` : '';
    return `<div class="hg" ${ctx.act('card')}>${head}<div class="hg-chart" style="--ch:${h}px">${out.svg}${note}</div>${out.legend}</div>`;
  }
}

defineCard(DoshyHistogram);
