import { HEATMAP_SPEC } from '@/features/lovelace/domain/doshy-heatmap.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { formatNumber, withUnit } from '@/features/lovelace/domain/lovelace-format.utils';
import { dataFrom, startOfDay } from '@/features/lovelace/domain/lovelace-grid-calendar.utils';
import {
  heatScale,
  heatSettings,
  rangeLabel,
  type HeatColors,
  type HeatConfig,
  type HeatSettings,
} from '@/features/lovelace/domain/lovelace-grid-heatmap-config.utils';
import {
  detailHtml,
  heatSvg,
  labelBox,
  labelPx,
  legendHtml,
  legendView,
} from '@/features/lovelace/domain/lovelace-grid-heatmap-svg.utils';
import {
  fitGrid,
  gridFrame,
  heatValues,
  summarize,
  type GridFrame,
} from '@/features/lovelace/domain/lovelace-grid-heatmap.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { readHeatPoints } from '@/features/lovelace/presentation/grid-heatmap-data.runtime';
import { HEATMAP_CSS } from '@/features/lovelace/presentation/grid-heatmap-styles.constants';

type Config = CardConfig &
  HeatConfig &
  HeatColors & {
    unit?: string;
    show_legend?: boolean;
    show_today?: boolean;
    show_detail?: boolean;
    empty_text?: string;
  };

const BODY_PAD = 24; // the card body's padding on both sides
const FALLBACK_WIDTH = 320;
const WIDE = 700;
const WIDE_LABEL_PX = 12;
const NARROW_LABEL_PX = 11;
const OVERFLOW_PX = 2;
const MIN_FIT_CELL = 6;
/** The data is asked again this often (the history cache also keeps it a minute, statistics five). */
const REFRESH_MS = 10 * 60_000;

class DoshyHeatmap extends DoshyBase<Config> {
  static override spec = HEATMAP_SPEC;

  private points: SeriesPoint[] = [];
  private ready = false;
  private failed = '';
  private version = 0;
  private requested = '';
  private selected: string | null = null;
  /** px: cells are no taller than this, when the card's fixed height cannot hold the grid (null: no limit) */
  private capH: number | null = null;
  private box = '';
  private frames: { sig: string; frame: GridFrame } | null = null;
  private memo: { sig: string; values: Map<string, number> } | null = null;

  constructor() {
    super();
    this.body.addEventListener('click', (e) => {
      const key = (e.target as Element | null)?.closest<SVGElement>('[data-k]')?.dataset.k;
      if (!key || this.cfg.show_detail === false) return;
      this.selected = this.selected === key ? null : key;
      this.requestPaint();
    });
  }

  protected override extraCss(): string {
    return HEATMAP_CSS;
  }

  protected override onConfig(): void {
    this.points = [];
    this.ready = false;
    this.failed = '';
    this.requested = '';
    this.selected = null;
    this.memo = null;
    this.capH = null;
    this.version++;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(REFRESH_MS);
  }

  // ---- data ------------------------------------------------------------------------------------------------------------------

  private keyOf(s: HeatSettings, now: number): string {
    const c = this.cfg;
    return [
      c.entity,
      s.mode,
      s.range,
      s.count,
      s.days,
      s.source,
      s.statistic,
      s.countState,
      s.weekStart,
      Math.floor(now / REFRESH_MS),
    ].join('|');
  }

  private ensureData(s: HeatSettings): void {
    const now = Date.now();
    const key = this.keyOf(s, now);
    const hass = this.hass;
    const id = this.cfg.entity;
    if (key === this.requested || !hass || !id) return;
    this.requested = key;
    const from = dataFrom(now, s.mode, s.range, s.count, s.days, s.weekStart);
    readHeatPoints(hass, id, s, from, now)
      .then((pts) => {
        if (this.requested !== key) return;
        this.points = pts;
        this.failed = '';
      })
      .catch((e: unknown) => {
        if (this.requested !== key) return;
        this.points = [];
        this.failed = e instanceof Error ? e.message : 'The history could not be read.';
      })
      .finally(() => {
        if (this.requested !== key) return;
        this.ready = true;
        this.version++;
        this.requestPaint();
      });
  }

  /** A card with a fixed height (a sections cell) cannot show everything: make the cells smaller until the grid fits, and once they are at their smallest the grid area scrolls. In a masonry column the card grows with its content and never overflows. */
  private fitToHeight(rows: number, cellH: number): void {
    const wrap = this.body.querySelector<HTMLElement>('.hm-wrap');
    const over = wrap ? wrap.scrollHeight - wrap.clientHeight : 0;
    if (over <= OVERFLOW_PX) return;
    const next = Math.max(MIN_FIT_CELL, Math.floor(cellH - over / Math.max(1, rows)));
    if (next >= cellH) return;
    this.capH = next;
    this.requestPaint();
  }

  protected override afterPaint(): void {
    this.fitToHeight(this.drawn.rows, this.drawn.cellH);
    this.ensureData(
      heatSettings(this.cfg, this.hass?.states[this.cfg.entity ?? '']?.attributes.state_class),
    );
  }

  private drawn = { rows: 1, cellH: 0 };

  /** The grid of cells: built once per day and setting (a year of days is a few hundred dates). */
  private frameOf(s: HeatSettings, locale: string | undefined): GridFrame {
    const now = Date.now();
    const sig = [
      s.mode,
      s.range,
      s.count,
      s.weekStart,
      locale,
      s.mode === 'hours' ? new Date(now).getHours() : '',
      startOfDay(now),
    ].join('|');
    if (this.frames?.sig !== sig)
      this.frames = {
        sig,
        frame: gridFrame({
          mode: s.mode,
          now,
          range: s.range,
          count: s.count,
          weekStart: s.weekStart,
          locale,
        }),
      };
    return this.frames.frame;
  }

  private valuesOf(s: HeatSettings): Map<string, number> {
    const sig = `${this.version}|${s.mode}|${s.aggregate}|${s.weekStart}`;
    if (this.memo?.sig !== sig)
      this.memo = { sig, values: heatValues(s.mode, this.points, s.aggregate, s.weekStart) };
    return this.memo.values;
  }

  // ---- drawing ---------------------------------------------------------------------------------------------------------------

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const s = heatSettings(c, ctx.st()?.attributes.state_class);
    const frame = this.frameOf(s, ctx.env.locale);
    const values = this.valuesOf(s);
    const sum = summarize(frame, values);
    const scale = heatScale(c, s, sum?.min ?? null, sum?.max ?? null);
    const unit = s.aggregate === 'count' ? '' : (c.unit ?? unitOf(ctx.st()));
    const format = (v: number): string =>
      unit
        ? withUnit(v, unit, c.decimals, ctx.env.locale)
        : formatNumber(v, c.decimals, ctx.env.locale);
    const labelX = ctx.style('label_x');
    const labelY = ctx.style('label_y');
    const avail = Math.max(120, (view.width || FALLBACK_WIDTH) - BODY_PAD);
    const fallbackPx = avail >= WIDE ? WIDE_LABEL_PX : NARROW_LABEL_PX;
    const box = labelBox(
      frame,
      labelPx(labelY, fallbackPx),
      labelPx(labelX, fallbackPx),
      labelY.visible !== false,
      labelX.visible !== false,
    );
    const boxKey = `${view.width}x${view.height}`;
    if (boxKey !== this.box) {
      this.box = boxKey;
      this.capH = null;
    }
    const fit = fitGrid({
      avail,
      cols: frame.cols,
      rows: frame.rows,
      gap: s.gap,
      cellSize: s.cellSize,
      labelW: box.labelW,
      square: s.mode === 'calendar',
      maxH: this.capH ?? undefined,
    });
    this.drawn = { rows: frame.rows, cellH: fit.cellH };
    this.tipCss = ctx.css('tooltip');
    const name = ctx.text('title', ctx.name());
    const title = ctx.name();
    const hasAction = !!(c.tap_action || c.elements?.cell?.tap_action);
    const svg = heatSvg({
      frame,
      values,
      scale,
      fit,
      box,
      shape: s.shape,
      cell: ctx.style('cell'),
      empty: ctx.style('cell_empty'),
      labelX,
      labelY,
      today: ctx.style('today'),
      showToday: c.show_today !== false,
      showTips: ctx.style('tooltip').visible !== false,
      selectedKey: this.selected,
      loading: !this.ready,
      format,
      labelFallback: fallbackPx,
      ariaLabel: sum
        ? `${title}: ${format(sum.min)} to ${format(sum.max)}, ${rangeLabel(s)}`
        : `${title}: no data, ${rangeLabel(s)}`,
      noDataText: 'No data',
      actAttrs: hasAction ? ctx.act('cell') : '',
    });
    const legend =
      c.show_legend !== false && ctx.visible('legend') && sum
        ? legendHtml(legendView(scale, format), ctx.at('legend', 'hm-legend'))
        : '';
    const note =
      this.ready && !sum
        ? `<div class="hm-note">${esc(this.failed || c.empty_text || 'No data for this period')}</div>`
        : '';
    const detail =
      c.show_detail !== false && ctx.visible('detail') && sum
        ? `<div ${ctx.at('detail', 'hm-detail')} aria-live="polite">${detailHtml(frame, values, format, this.selected, sum.peak)}</div>`
        : '';
    const icon = ctx.visible('title') ? ctx.icon('title', undefined, HEATMAP_SPEC.icon) : '';
    const head = `<div class="dc-head" ${ctx.act('title')}>${icon}<div class="dc-grow"><div ${ctx.at('title', 'dc-title')}>${name}</div><div class="dc-sub">${esc(rangeLabel(s))}</div></div></div>`;
    return `${head}<div class="hm-wrap"><div class="hm-scroll${fit.overflow ? ' over' : ''}">${svg}</div>${note}${legend}${detail}</div>`;
  }
}

defineCard(DoshyHeatmap);
