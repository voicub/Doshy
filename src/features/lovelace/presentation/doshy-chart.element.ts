import { errorMessage } from '@/core/utils/guards.utils';
import { CHART_SPEC } from '@/features/lovelace/domain/doshy-chart.spec';
import { buildScene } from '@/features/lovelace/domain/lovelace-chart-scene.utils';
import type { ChartScene } from '@/features/lovelace/domain/lovelace-chart-scene.model';
import {
  chipPeriods,
  periodOf,
  planSeries,
  requestSignature,
  sourceFor,
  type SeriesPlan,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type { Range } from '@/features/lovelace/domain/lovelace-chart-zoom.utils';
import { conditionEntities } from '@/features/lovelace/domain/lovelace-visibility.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { withUnit } from '@/features/lovelace/domain/lovelace-format.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import { periodRange, type Period } from '@/features/lovelace/domain/lovelace-series.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  FRESH_MS,
  loadChart,
  type ChartData,
} from '@/features/lovelace/presentation/chart-data.runtime';
import { attachInteraction } from '@/features/lovelace/presentation/chart-interaction.runtime';
import {
  dataNotes,
  footHtml,
  headHtml,
  legendHtml,
  notesHtml,
  type LegendItem,
} from '@/features/lovelace/presentation/chart-legend.utils';
import {
  ChartOverlay,
  type OverlayStyle,
} from '@/features/lovelace/presentation/chart-overlay.runtime';
import { renderChart } from '@/features/lovelace/presentation/chart-render.utils';
import {
  DEFAULT_FONT,
  sceneInput,
  sceneSeries,
} from '@/features/lovelace/presentation/chart-scene-input.utils';
import { CHART_CSS } from '@/features/lovelace/presentation/chart-styles.constants';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';

const RETRY_MS = 30_000;
const REFRESH_TICK_MS = 30_000;
const MIN_PLOT_H = 180;
const MAX_MIN_PLOT_H = 360;

class DoshyChart extends DoshyBase<CardConfig> {
  static override spec = CHART_SPEC;

  private plan: { series: SeriesPlan[]; dropped: number } = { series: [], dropped: 0 };
  private period: Period = 'day';
  private data?: ChartData;
  private loading = '';
  private failed?: { signature: string; at: number; message: string };
  private hiddenKeys = new Set<string>();
  private zoomRange: Range | null = null;
  private scene?: ChartScene;
  private plotSize = { w: 0, h: 0 };
  private overlayStyle: OverlayStyle = { cross: '', tip: '' };
  private wired?: HTMLElement;
  private unwire?: () => void;

  constructor() {
    super();
    this.body.addEventListener('click', (e) => this.onClick(e));
  }

  protected override extraCss(): string {
    return CHART_CSS;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(REFRESH_TICK_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unwire?.();
    this.unwire = undefined;
    this.wired = undefined;
  }

  protected override onConfig(cfg: CardConfig): void {
    this.plan = planSeries(cfg);
    this.period = periodOf(cfg.period);
    this.hiddenKeys = new Set(this.plan.series.filter((s) => s.hidden).map((s) => s.key));
    this.zoomRange = null;
    this.failed = undefined;
  }

  /** Series entities repaint the card only when a rule styles by their state; the history refresh moves the data. */
  protected override entityIds(): string[] {
    const c = this.cfg;
    const rules = (c.rules ?? []).map((r) => r.entity);
    const series = c.rules?.length ? this.plan.series.map((s) => s.entity) : [];
    return [...rules, ...series, ...conditionEntities(c.visibility)].filter(
      (x): x is string => typeof x === 'string',
    );
  }

  // ---- events ----------------------------------------------------------------------------------------------------------------------

  private onClick(e: MouseEvent): void {
    const el = (e.target as Element | null)?.closest<HTMLElement>(
      '[data-period],[data-ser],[data-zoom]',
    );
    if (!el) return;
    if (el.dataset.period) {
      this.period = periodOf(el.dataset.period);
      this.zoomRange = null;
    } else if (el.dataset.ser !== undefined) {
      const k = el.dataset.ser;
      if (this.hiddenKeys.has(k)) this.hiddenKeys.delete(k);
      else this.hiddenKeys.add(k);
    } else this.zoomRange = null;
    this.requestPaint();
  }

  // ---- painting --------------------------------------------------------------------------------------------------------------------

  private signature(): string {
    return requestSignature(
      this.plan.series,
      this.period,
      this.cfg.source,
      this.cfg.compare === true,
    );
  }

  private fmtLatest(s: { unit: string; points: { v: number }[] }): string {
    const last = s.points[s.points.length - 1];
    return last
      ? withUnit(
          last.v,
          s.unit,
          typeof this.cfg.decimals === 'number' ? this.cfg.decimals : undefined,
          this.hass?.locale?.language,
        )
      : '';
  }

  private state(message: string, busy = false): string {
    return `<div class="ch-plot" tabindex="-1"><div class="ch-state ${busy ? 'busy' : ''}" style="position:absolute;inset:0">${esc(message)}</div><div class="ch-ovl" data-keep></div></div>`;
  }

  private head(ctx: CardContext): string {
    const c = this.cfg;
    const single = this.plan.series.length === 1 ? ctx.name(this.plan.series[0].entity) : '';
    return headHtml(ctx, {
      title: ctx.visible('title') ? ctx.text('title', c.name || single) : '',
      hasIcon: ctx.visible('icon') && !!(c.icon || ctx.style('icon').icon),
      periods:
        c.show_periods === false || !this.plan.series.length
          ? null
          : chipPeriods(c.periods, this.period),
      period: this.period,
      zoomed: this.zoomRange !== null,
    });
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const head = this.head(ctx);
    if (!this.plan.series.length)
      return `${head}${this.state('Pick an entity (entity:) or add series to chart.')}`;
    const sig = this.signature();
    const failedHere = this.failed?.signature === sig;
    // the data of the period before stays (dimmed) while the new one loads, so a switch never blanks the chart
    const data = failedHere ? undefined : this.data;
    const stale = !!data && data.signature !== sig;
    if (!data)
      return `${head}${this.state(failedHere ? (this.failed?.message ?? '') : 'Loading history', !failedHere)}`;
    const gap = 12;
    const base = this.plotSize.w || Math.max(120, view.width - gap * 2);
    const minH = Math.round(clamp(base * 0.5, MIN_PLOT_H, MAX_MIN_PLOT_H));
    const size = { w: Math.round(base), h: Math.round(this.plotSize.h || minH) };
    const window = this.zoomRange ?? { from: data.from, to: data.to };
    const series = sceneSeries(ctx, this.plan.series, data);
    const scene = buildScene(
      sceneInput(ctx, c, series, data, size, window, this.hiddenKeys, this.hass?.locale?.language),
    );
    this.scene = scene;
    const font = ctx.style('labels').font_size ?? DEFAULT_FONT;
    this.overlayStyle = {
      cross: styleToSvg(ctx.style('crosshair')),
      tip: ctx.css('tooltip'),
      decimals: typeof c.decimals === 'number' ? c.decimals : undefined,
      locale: this.hass?.locale?.language,
    };
    const allEmpty = series.every((s) => !s.data.points.length);
    const label = `${c.name || this.plan.series.map((s) => s.name ?? s.entity).join(', ')}, ${periodRange(this.period, data.to).label}`;
    const svg = allEmpty
      ? `<div class="ch-state" style="position:absolute;inset:0">${esc('No data in this period.')}</div>`
      : renderChart(ctx, scene, {
          grid: c.show_grid !== false,
          gridVertical: c.grid_vertical === true,
          axes: c.show_axes !== false,
          font,
          animate: c.animate !== false,
          animated: view.animated,
          compare: c.compare === true,
          locale: this.hass?.locale?.language,
          label,
          key: [
            this.period,
            this.plan.series.map((s) => s.shape + s.mode).join(),
            scene.series.length ? 1 : 0,
            c.compare === true,
            c.stacked === true,
            c.chart_type,
          ].join('|'),
        });
    const items: LegendItem[] = series.map((s) => ({
      key: s.key,
      label: s.label,
      color: s.color,
      bar: s.shape === 'bar',
      value: this.fmtLatest(s.data),
      off:
        this.hiddenKeys.has(s.key) ||
        (s.data.points.length > 0 && !scene.series.some((g) => g.plan.key === s.key)),
    }));
    const legendOn =
      typeof c.show_legend === 'boolean' ? c.show_legend : this.plan.series.length > 1;
    const notes = [
      ...scene.notes,
      ...dataNotes(
        series.map((s) => ({
          label: s.label,
          empty: !s.data.points.length,
          statistics: sourceFor(c.source, this.period, s) === 'statistics',
        })),
      ),
    ];
    if (this.plan.dropped)
      notes.push(`Only the first 12 series are drawn (${this.plan.dropped} more in the config).`);
    return `${head}<div class="ch-plot${stale ? ' stale' : ''}" aria-busy="${stale}" style="--ch-min:${minH}px" tabindex="0" role="group" aria-label="${esc(`${label}. Arrow keys move the cursor, plus and minus zoom, zero resets.`)}">${svg}<div class="ch-ovl" data-keep></div></div>${footHtml(legendOn ? legendHtml(ctx, items) : '', notesHtml(notes))}`;
  }

  protected override afterPaint(): void {
    const plot = this.body.querySelector<HTMLElement>('.ch-plot');
    if (!plot) return;
    if (plot !== this.wired) {
      this.unwire?.();
      this.wired = plot;
      const ovl = plot.querySelector<HTMLElement>('.ch-ovl');
      if (ovl) {
        const overlay = new ChartOverlay(ovl);
        this.unwire = attachInteraction(plot, {
          scene: () => this.scene,
          bounds: () => (this.data ? { from: this.data.from, to: this.data.to } : undefined),
          zoom: () => this.zoomRange,
          setZoom: (r) => {
            this.zoomRange = r;
            this.requestPaint();
          },
          enabled: () => this.cfg.zoom !== false,
          overlay,
          style: () => this.overlayStyle,
        });
      }
    }
    const w = plot.clientWidth;
    const h = plot.clientHeight;
    if (
      w > 0 &&
      h > 0 &&
      (Math.abs(w - this.plotSize.w) > 1 || Math.abs(h - this.plotSize.h) > 1)
    ) {
      this.plotSize = { w, h };
      this.requestPaint();
    }
    this.ensureData();
  }

  private ensureData(): void {
    const hass = this.hass;
    const sig = this.signature();
    if (!hass || !this.isConnected || !this.plan.series.length || this.loading === sig) return;
    const d = this.data;
    if (d?.signature === sig && Date.now() - d.fetchedAt < FRESH_MS[this.period]) return;
    if (this.failed?.signature === sig && Date.now() - this.failed.at < RETRY_MS) return;
    this.loading = sig;
    loadChart(hass, {
      series: this.plan.series,
      period: this.period,
      source: this.cfg.source,
      compare: this.cfg.compare === true,
      signature: sig,
      now: Date.now(),
    })
      .then((next) => {
        if (this.loading !== sig) return;
        this.loading = '';
        this.failed = undefined;
        this.data = next;
        this.requestPaint();
      })
      .catch((e: unknown) => {
        if (this.loading !== sig) return;
        this.loading = '';
        this.failed = { signature: sig, at: Date.now(), message: errorMessage(e) };
        this.requestPaint();
      });
  }
}

defineCard(DoshyChart);
