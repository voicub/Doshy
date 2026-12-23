import { ENERGY_BARS_SPEC } from '@/features/lovelace/domain/doshy-energy-bars.spec';
import type { BarKey, BarMode } from '@/features/lovelace/domain/lovelace-energy-stats-bars.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { EnergyUnitChoice } from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';
import {
  completedBuckets,
  shiftPeriod,
  type StatsUnit,
} from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import {
  co2Intensity,
  resolvePrices,
} from '@/features/lovelace/domain/lovelace-energy-stats-price.utils';
import { hasEnergy } from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import {
  summarize,
  type DeltaMetric,
} from '@/features/lovelace/domain/lovelace-energy-stats-summary.utils';
import { entityRefs } from '@/features/lovelace/domain/lovelace-entity.utils';
import { cx } from '@/features/lovelace/domain/lovelace-html.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { chartHtml, keysOfMode } from '@/features/lovelace/presentation/energy-bars-chart.utils';
import {
  deltaChipHtml,
  legendHtml,
  ringsHtml,
  tilesHtml,
  type Has,
} from '@/features/lovelace/presentation/energy-bars-sections.utils';
import { BARS_CSS } from '@/features/lovelace/presentation/energy-bars-styles.constants';
import {
  bindStatsControls,
  navRowHtml,
  offeredUnits,
  runStatsAction,
  unitSwitchHtml,
  type HeaderInput,
} from '@/features/lovelace/presentation/energy-stats-header.utils';
import { StatsFeed, type FeedConfig } from '@/features/lovelace/presentation/energy-stats.runtime';
import { STATS_CSS } from '@/features/lovelace/presentation/energy-stats-styles.constants';

type BarsConfig = CardConfig &
  FeedConfig & {
    periods?: StatsUnit[];
    mode?: BarMode;
    unit?: EnergyUnitChoice;
    chart_height?: number;
    zoom?: boolean;
    show_rings?: boolean;
    show_totals?: boolean;
    show_legend?: boolean;
    compare?: boolean;
    delta_metric?: DeltaMetric;
    price_entity?: string;
    price?: number;
    export_price_entity?: string;
    export_price?: number;
    show_cost?: boolean;
    co2_entity?: string;
    co2_factor?: number;
    show_co2?: boolean;
  };

const WIDE_PX = 700;
const SIDE_PX = 196 + 16;
const PAD_PX = 34;
const CHART_NARROW = 180;
const CHART_WIDE = 230;
const MIN_CHART = 60;
const MIN_CHART_W = 100;
const REFRESH_MS = 5 * 60_000;
const NARROW_RING = 78;
const WIDE_RING = 88;

class DoshyEnergyBars extends DoshyBase<BarsConfig> {
  static override spec = ENERGY_BARS_SPEC;
  private readonly feed = new StatsFeed(() => this.requestPaint());
  private readonly off = new Set<BarKey>();
  private touch = false;
  private armed = '';
  private periodSetting = '';

  constructor() {
    super();
    this.body.addEventListener(
      'pointerdown',
      (e) => (this.touch = (e as PointerEvent).pointerType === 'touch'),
      true,
    );
    bindStatsControls(this.body, (action) => this.act(action));
  }

  protected override extraCss(): string {
    return STATS_CSS + BARS_CSS;
  }

  protected override entityIds(): string[] {
    const c = this.cfg;
    return [
      ...super.entityIds(),
      ...entityRefs(c.solar_entities),
      c.price_entity,
      c.export_price_entity,
      c.co2_entity,
    ].filter((x): x is string => typeof x === 'string');
  }

  protected override onConfig(cfg: BarsConfig): void {
    const setting = `${cfg.period ?? 'day'}|${cfg.first_weekday ?? 'monday'}`;
    if (setting === this.periodSetting) return;
    this.periodSetting = setting;
    this.feed.reset(cfg.period ?? 'day', cfg.first_weekday);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(REFRESH_MS);
  }

  private act(action: string): void {
    if (action.startsWith('legend:')) {
      const key = action.slice(7) as BarKey;
      const hide = !this.off.has(key);
      for (const k of key === 'battery' ? (['battery', 'batteryIn'] as const) : [key]) {
        if (hide) this.off.add(k);
        else this.off.delete(k);
      }
      return this.requestPaint();
    }
    if (action.startsWith('zoom:') && this.touch && this.armed !== action) {
      this.armed = action; // a finger: the first tap shows the tooltip, the second zooms
      return;
    }
    this.armed = '';
    this.hideTip();
    runStatsAction(this.feed, action);
  }

  private chartHeight(wide: boolean): number {
    const set = this.cfg.chart_height;
    return typeof set === 'number' && set >= MIN_CHART ? set : wide ? CHART_WIDE : CHART_NARROW;
  }

  protected override content(ctx: CardContext, view: View): string {
    const hass = this.hass;
    if (!hass) return '';
    const c = this.cfg;
    const now = Date.now();
    const locale = hass.locale?.language ?? hass.language;
    this.tipCss = ctx.css('tooltip');
    this.feed.ensurePrefs(hass, c.source);
    const sources = this.feed.sources(c);
    const period = this.feed.period;
    const head: HeaderInput = {
      period,
      trail: this.feed.trail,
      units: offeredUnits(c.periods),
      now,
      locale,
    };
    const wide = view.width >= WIDE_PX;
    const switcher = unitSwitchHtml(ctx, head);
    const title = ctx.visible('title')
      ? `<div class="dc-head es-head">${ctx.icon('title', undefined, 'mdi:lightning-bolt')}<div ${ctx.at('title', 'dc-title')}>${ctx.text('title', String(c.name || 'Energy'))}</div>${switcher}</div>`
      : `<div class="es-head">${switcher}</div>`;
    const wrap = (inner: string, extra = '', loading = false) =>
      `<div class="${cx('es', wide && 'wide', loading && 'loading')}">${title}${navRowHtml(ctx, head, extra)}${inner}</div>`;
    const note = (text: string) => wrap(`<div class="es-note">${text}</div>`);

    if (!hasEnergy(sources)) {
      if (c.source !== 'manual' && this.feed.prefs === undefined)
        return wrap('<div class="es-skel"></div>');
      return note(
        'No energy statistics yet. Choose sources in the card settings, or set up the Energy dashboard in Home Assistant.',
      );
    }
    const cur = this.feed.get(hass, sources, period);
    const prev = c.compare === false ? null : this.feed.get(hass, sources, shiftPeriod(period, -1));
    if (!cur.series)
      return cur.failed
        ? note('The energy statistics could not be read. They will be tried again shortly.')
        : wrap(`<div class="es-skel" style="height:${this.chartHeight(wide)}px"></div>`);

    const summary = summarize(cur.series, cur.series.buckets.length);
    const t = summary.totals;
    const empty = t.home + t.solar + t.gridImport + t.gridExport === 0;
    const has: Has = {
      import: sources.gridImport.length > 0,
      solar: sources.solar.length > 0,
      battery: sources.batteryOut.length + sources.batteryIn.length > 0,
      export: sources.gridExport.length > 0,
    };
    const mode = c.mode ?? 'stacked';
    const unit = c.unit ?? 'auto';
    const delta = prev?.series
      ? deltaChipHtml(ctx, summary, prev.series, {
          metric: c.delta_metric ?? 'consumption',
          unit,
          periodUnit: period.unit,
          elapsed: completedBuckets(period, now),
          locale,
        })
      : '';
    if (empty)
      return wrap(
        '<div class="es-main"><div class="es-note es-empty-chart">No energy recorded in this period.</div></div>',
        delta,
        cur.loading,
      );

    const chartW = Math.max(MIN_CHART_W, view.width - PAD_PX - (wide ? SIDE_PX : 0));
    const chart = chartHtml({
      ctx,
      width: chartW,
      height: this.chartHeight(wide),
      period,
      buckets: cur.series.buckets,
      summary,
      mode,
      unit,
      hidden: this.off,
      zoomable: c.zoom !== false,
      now,
      locale,
      touch: this.touch,
    });
    const legend =
      c.show_legend === false || !ctx.visible('legend')
        ? ''
        : legendHtml(ctx, keysOfMode(mode, has), this.off);
    const rings =
      c.show_rings === false ? '' : ringsHtml(ctx, summary, wide ? WIDE_RING : NARROW_RING, has);
    const tiles =
      c.show_totals === false
        ? ''
        : tilesHtml(ctx, summary, {
            unit,
            showCost: c.show_cost !== false,
            showCo2: c.show_co2 !== false,
            prices: resolvePrices(c, sources, hass.states),
            intensity: co2Intensity(c, hass.states),
            currency: hass.config?.currency,
            locale,
            has,
          });
    const side = rings ? `<div class="es-side">${rings}</div>` : '';
    return wrap(
      `<div class="es-main"><div class="es-chartcol">${chart}${legend}</div>${side}</div>${tiles}`,
      delta,
      cur.loading,
    );
  }
}

defineCard(DoshyEnergyBars);
