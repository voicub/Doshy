import { TIMELINE_SPEC } from '@/features/lovelace/domain/doshy-timeline.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  MAX_PAST_MS,
  defaultRange,
  panRange,
  sameRange,
  windowOf,
  zoomRange,
  type Range,
} from '@/features/lovelace/domain/lovelace-grid-window.utils';
import {
  labelsOnTop,
  parseLanes,
  timelineSettings,
  type TimelineConfig,
  type TimelineSettings,
} from '@/features/lovelace/domain/lovelace-grid-timeline-config.utils';
import { HATCH_DEFS } from '@/features/lovelace/domain/lovelace-grid-timeline-svg.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  historyRows,
  stateSegments,
  type Segment,
} from '@/features/lovelace/domain/lovelace-series.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type DragHandler,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import {
  buildPlot,
  controlsHtml,
  laneHtml,
  type Plot,
} from '@/features/lovelace/presentation/grid-timeline-plot.runtime';
import { TIMELINE_CSS } from '@/features/lovelace/presentation/grid-timeline-styles.constants';
import { fetchHistory } from '@/features/lovelace/presentation/history.runtime';

type Config = CardConfig & TimelineConfig;

const BODY_PAD = 24;
const FALLBACK_WIDTH = 320;
const LABEL_GAP = 10;
const MIN_BESIDE_PLOT = 120;
/** The history is read again this often while the window follows the clock. */
const REFRESH_MS = 5 * 60_000;
const TICK_MS = 60_000;
const ZOOM_STEP = 0.5;
const WHEEL_RATE = 0.0025;
const KEY_PAN = 0.25;
const OVERFLOW_PX = 2;
const MIN_FIT_LANE = 12;

type Frame = { ctx: CardContext; plotW: number };

class DoshyTimeline extends DoshyBase<Config> {
  static override spec = TIMELINE_SPEC;

  private range: Range = defaultRange('day');
  private base = new Map<string, Segment[]>();
  private loaded: { from: number; at: number } | null = null;
  private inflight = false;
  private failed = '';
  private intro = true;
  private frame: Frame | null = null;
  private redrawing = false;
  /** px: a lane height smaller than the setting, when the card's fixed height cannot hold the lanes (null: as set) */
  private fitH: number | null = null;
  private box = '';

  constructor() {
    super();
    this.body.addEventListener('click', (e) => {
      const z = (e.target as Element | null)?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
      if (z) this.zoomBy(z === 'in' ? ZOOM_STEP : z === 'out' ? 1 / ZOOM_STEP : 0, 0.5);
    });
    this.body.addEventListener(
      'wheel',
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || !this.settings().zoom) return;
        const track = this.body.querySelector('.tl-track')?.getBoundingClientRect();
        if (!track?.width) return;
        e.preventDefault();
        this.zoomBy(
          Math.min(2, Math.max(0.5, Math.exp(e.deltaY * WHEEL_RATE))),
          (e.clientX - track.left) / track.width,
        );
      },
      { passive: false },
    );
    this.body.addEventListener('keydown', (e) => {
      if (!(e.target as Element | null)?.closest('.tl-lane') || !this.settings().zoom) return;
      const move = e.key === 'ArrowLeft' ? KEY_PAN : e.key === 'ArrowRight' ? -KEY_PAN : 0;
      if (move) this.setRange(panRange(this.range, move, Date.now()), true);
      else if (e.key === '+' || e.key === '-')
        this.zoomBy(e.key === '+' ? ZOOM_STEP : 1 / ZOOM_STEP, 0.5);
      else return;
      e.preventDefault();
    });
  }

  protected override extraCss(): string {
    return TIMELINE_CSS;
  }

  protected override onConfig(): void {
    this.range = defaultRange(this.settings().period);
    this.base = new Map();
    this.loaded = null;
    this.failed = '';
    this.intro = true;
    this.fitH = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(TICK_MS);
  }

  private settings(): TimelineSettings {
    const s = timelineSettings(this.cfg);
    return this.fitH === null || this.fitH >= s.laneH
      ? s
      : { ...s, laneH: this.fitH, radius: Math.min(s.radius, this.fitH / 2) };
  }

  // ---- window and data ---------------------------------------------------------------------------------------------------------

  private zoomBy(factor: number, anchor: number): void {
    const now = Date.now();
    this.setRange(
      factor === 0
        ? defaultRange(this.settings().period)
        : zoomRange(this.range, factor, anchor, now),
      true,
    );
  }

  /** Move the window: redraw the plot parts straight away (no full paint), and read more history when the window left what was loaded. */
  private setRange(next: Range, settled: boolean): void {
    if (sameRange(next, this.range)) return;
    this.range = next;
    if (!this.redrawing) {
      this.redrawing = true;
      requestAnimationFrame(() => {
        this.redrawing = false;
        this.redraw();
      });
    }
    if (settled) this.ensureData();
  }

  private ensureData(): void {
    const hass = this.hass;
    const lanes = parseLanes(this.cfg.entities);
    if (!hass || !lanes.length || this.inflight) return;
    const now = Date.now();
    const win = windowOf(this.range, now);
    const stale = this.range.end === null && !!this.loaded && now - this.loaded.at > REFRESH_MS;
    if (this.loaded && win.from >= this.loaded.from && !stale) return;
    const from = Math.max(now - MAX_PAST_MS, win.from - (win.to - win.from));
    this.inflight = true;
    fetchHistory(
      hass,
      lanes.map((l) => l.entity),
      from,
      now,
    )
      .then((answer) => {
        this.base = new Map(
          lanes.map((l) => [l.entity, stateSegments(historyRows(answer, l.entity), from, now)]),
        );
        this.loaded = { from, at: now };
        this.failed = '';
      })
      .catch((e: unknown) => {
        this.loaded = { from, at: now };
        this.failed = e instanceof Error ? e.message : 'The history could not be read.';
      })
      .finally(() => {
        this.inflight = false;
        this.requestPaint();
        this.ensureData();
      });
  }

  protected override afterPaint(ctx: CardContext, view: View): void {
    this.frame = { ctx, plotW: this.plotWidth(view.width) };
    this.fitToHeight();
    this.ensureData();
  }

  /** A card with a fixed height (a sections cell) cannot show everything: make the lanes lower until it does, and once they are at their lowest the lanes scroll. In a masonry column the card grows with its content and never overflows. */
  private fitToHeight(): void {
    const tl = this.body.querySelector<HTMLElement>('.tl');
    const over = tl ? tl.scrollHeight - tl.clientHeight : 0;
    const lanes = parseLanes(this.cfg.entities).length;
    if (over <= OVERFLOW_PX || !lanes) return;
    const laneH = this.settings().laneH;
    const next = Math.max(MIN_FIT_LANE, Math.floor(laneH - over / lanes));
    if (next >= laneH) return;
    this.fitH = next;
    this.requestPaint();
  }

  /** Labels above the lanes: as set (or by the card width), and always when a column of labels beside the lanes would leave them under MIN_BESIDE_PLOT px. */
  private labelsAbove(width: number): boolean {
    const s = this.settings();
    return (
      labelsOnTop(s.labelPosition, width) ||
      width - BODY_PAD - s.labelW - LABEL_GAP < MIN_BESIDE_PLOT
    );
  }

  private plotWidth(width: number): number {
    const s = this.settings();
    const room = (width || FALLBACK_WIDTH) - BODY_PAD;
    return Math.max(
      80,
      this.labelsAbove(width || FALLBACK_WIDTH) ? room : room - s.labelW - LABEL_GAP,
    );
  }

  // ---- drawing ---------------------------------------------------------------------------------------------------------------

  protected override content(ctx: CardContext, view: View): string {
    const box = `${view.width}x${view.height}`;
    if (box !== this.box) {
      this.box = box;
      this.fitH = null;
    }
    const s = this.settings();
    const width = view.width || FALLBACK_WIDTH;
    const top = this.labelsAbove(width);
    const plotW = this.plotWidth(view.width);
    const plot = this.plotOf(ctx, plotW);
    this.tipCss = ctx.css('tooltip');
    const icon = ctx.visible('title') ? ctx.icon('title', undefined, TIMELINE_SPEC.icon) : '';
    const controls = s.zoom && ctx.visible('controls') ? controlsHtml(ctx, plot.zoomed) : '';
    const head = `<div class="dc-head tl-head" ${ctx.act('title')}>${icon}<div class="dc-grow tl-heading"><div ${ctx.at('title', 'dc-title')}>${ctx.text('title', ctx.name())}</div><div class="dc-sub tl-sub">${plot.sub}</div></div>${controls}</div>`;
    if (!plot.lanes.length)
      return `${head}<div class="dc-empty">Add entities to see their history.</div>`;
    const fresh = this.intro && !!this.loaded && this.loaded.at > 0;
    const lanes = plot.lanes.map((p, i) => laneHtml(ctx, s, p, i, fresh)).join('');
    if (fresh) this.intro = false;
    const note = this.failed ? `<div class="tl-note">${esc(this.failed)}</div>` : '';
    const vars = `--lw:${s.labelW}px;--gap:${s.gap}px;--lh:${s.laneH}px`;
    return `${head}<div class="tl ${top ? 'top' : 'left'}${s.zoom ? ' pan' : ''}" style="${vars}">${HATCH_DEFS}<div class="tl-rows"><svg class="tl-ov">${plot.overlay}</svg>${lanes}</div><div class="tl-axisrow"><svg class="tl-axis-svg">${plot.axis}</svg></div>${note}<div class="tl-lgw">${plot.legend}</div></div>`;
  }

  private plotOf(ctx: CardContext, plotW: number): Plot {
    return buildPlot({
      ctx,
      cfg: this.cfg,
      settings: this.settings(),
      range: this.range,
      segments: this.loaded ? this.base : null,
      loadedFrom: this.loaded?.from ?? 0,
      plotW,
    });
  }

  /** Write the moving parts of the plot (segments, grid, axis, legend, range text) into the page, for a pan or a zoom, without a full paint. */
  private redraw(): void {
    const f = this.frame;
    if (!f) return;
    const plot = this.plotOf(f.ctx, f.plotW);
    for (const p of plot.lanes) {
      const svg = Array.from(this.body.querySelectorAll<SVGElement>('.tl-ts')).find(
        (el) => el.dataset.lane === p.lane.entity,
      );
      if (svg) {
        svg.classList.remove('fresh');
        svg.innerHTML = p.markup;
      }
    }
    const set = (sel: string, html: string): void => {
      const el = this.body.querySelector(sel);
      if (el) el.innerHTML = html;
    };
    set('.tl-ov', plot.overlay);
    set('.tl-axis-svg', plot.axis);
    set('.tl-lgw', plot.legend);
    set('.tl-sub', plot.sub);
    const reset = this.body.querySelector<HTMLElement>('[data-zoom="reset"]');
    if (reset) reset.hidden = !plot.zoomed;
  }

  protected override dragHandler(id: string, el: HTMLElement): DragHandler | null {
    if (id !== 'lane' || !this.settings().zoom) return null;
    const width = el.querySelector('.tl-track')?.getBoundingClientRect().width || 1;
    const start = this.range;
    return {
      start: () => this.hideTip(),
      move: (dx) => this.setRange(panRange(start, dx / width, Date.now()), false),
      end: () => {
        this.ensureData();
        this.requestPaint();
      },
    };
  }
}

defineCard(DoshyTimeline);
