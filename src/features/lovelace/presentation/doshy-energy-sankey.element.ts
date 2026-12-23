import { ENERGY_SANKEY_SPEC } from '@/features/lovelace/domain/doshy-energy-sankey.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  selfConsumption,
  selfSufficiency,
  splitDevices,
  type Flows,
} from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';
import {
  energyLabel,
  percentText,
  type EnergyUnitChoice,
} from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';
import type { StatsUnit } from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import {
  liveSankeyInput,
  periodSankeyInput,
  type SankeyInput,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey-data.utils';
import { layoutSankey } from '@/features/lovelace/domain/lovelace-energy-stats-sankey-layout.utils';
import {
  buildSankey,
  DEFAULT_LABELS,
  supplyOf,
  type SankeyKind,
  type SankeyLabels,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey.utils';
import {
  hasEnergy,
  liveReadings,
  type LiveConfig,
} from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { nameOf, numberOf, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { clamp, powerText, toWatts } from '@/features/lovelace/domain/lovelace-format.utils';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import {
  bindStatsControls,
  navRowHtml,
  offeredUnits,
  runStatsAction,
  unitSwitchHtml,
  type HeaderInput,
} from '@/features/lovelace/presentation/energy-stats-header.utils';
import { SANKEY_CSS } from '@/features/lovelace/presentation/energy-sankey-styles.constants';
import {
  NODE_ELEMENT,
  nodeColor,
  sankeyHtml,
} from '@/features/lovelace/presentation/energy-sankey-render.utils';
import { STATS_CSS } from '@/features/lovelace/presentation/energy-stats-styles.constants';
import { StatsFeed, type FeedConfig } from '@/features/lovelace/presentation/energy-stats.runtime';

type SankeyConfig = CardConfig &
  FeedConfig &
  LiveConfig & {
    mode?: 'period' | 'live';
    periods?: StatsUnit[];
    max_devices?: number;
    min_share?: number;
    hide?: SankeyKind[];
    names?: Record<string, unknown>;
    unit?: EnergyUnitChoice;
    show_percent?: boolean;
    show_legend?: boolean;
    chart_height?: number;
  };

const REFRESH_MS = 5 * 60_000;
const PAD_PX = 34;
const MIN_WIDTH = 100;
const HEIGHT_NARROW = 330;
const HEIGHT_WIDE = 360;
const HOME_LABEL_ROOM = 34;

/** Live power in watts: the state read in its own unit (kW to W), or as is when the unit is not a power unit. */
const watts = (st: Parameters<typeof numberOf>[0]): number | null => {
  const v = numberOf(st);
  if (v === null) return null;
  return toWatts(v, unitOf(st)) ?? v;
};

class DoshyEnergySankey extends DoshyBase<SankeyConfig> {
  static override spec = ENERGY_SANKEY_SPEC;
  private readonly feed = new StatsFeed(() => this.feedChanged());
  private highlight = '';
  private periodSetting = '';
  private prefsWatched = false;

  constructor() {
    super();
    bindStatsControls(this.body, (action) => {
      this.setHighlight('');
      runStatsAction(this.feed, action);
    });
    const at = (e: Event): string => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-sn],[data-sl]');
      return el?.dataset.sn ? `n:${el.dataset.sn}` : el?.dataset.sl ? `l:${el.dataset.sl}` : '';
    };
    this.body.addEventListener(
      'pointerover',
      (e) => (e as PointerEvent).pointerType !== 'touch' && this.setHighlight(at(e)),
    );
    this.body.addEventListener('pointerleave', () => this.setHighlight(''));
    this.body.addEventListener(
      'pointerdown',
      (e) => (e as PointerEvent).pointerType === 'touch' && this.setHighlight(at(e)),
    );
    this.body.addEventListener('focusin', (e) => this.setHighlight(at(e)));
    this.body.addEventListener('focusout', () => this.setHighlight(''));
  }

  protected override extraCss(): string {
    return STATS_CSS + SANKEY_CSS;
  }

  private setHighlight(v: string): void {
    if (v === this.highlight) return;
    this.highlight = v;
    this.requestPaint();
  }

  /** The preferences arrived: in live mode their power sensors must start repainting the card, so the watched entities are worked out again. */
  private feedChanged(): void {
    if (this.cfg?.mode === 'live' && !this.prefsWatched && this.feed.prefs) {
      this.prefsWatched = true;
      this.setConfig(this.cfg);
      return;
    }
    this.requestPaint();
  }

  protected override entityIds(): string[] {
    const c = this.cfg;
    const live =
      c.mode === 'live'
        ? (liveReadings(
            c,
            this.feed.prefs ?? null,
            () => 0,
            (id) => id,
          )?.ids ?? [])
        : [];
    return [...super.entityIds(), ...live].filter((x, i, a) => a.indexOf(x) === i);
  }

  protected override onConfig(cfg: SankeyConfig): void {
    const setting = `${cfg.period ?? 'day'}|${cfg.first_weekday ?? 'monday'}`;
    if (setting === this.periodSetting) return;
    this.periodSetting = setting;
    this.feed.reset(cfg.period ?? 'day', cfg.first_weekday);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(REFRESH_MS);
  }

  protected override content(ctx: CardContext, view: View): string {
    const hass = this.hass;
    if (!hass) return '';
    const c = this.cfg;
    const live = c.mode === 'live';
    const now = Date.now();
    const locale = hass.locale?.language ?? hass.language;
    this.tipCss = ctx.css('tooltip');
    this.feed.ensurePrefs(hass, c.source);
    const period = this.feed.period;
    const head: HeaderInput = {
      period,
      trail: this.feed.trail,
      units: offeredUnits(c.periods),
      now,
      locale,
    };
    const switcher = live ? '<span class="sk-live"><i></i>Live</span>' : unitSwitchHtml(ctx, head);
    const title = ctx.visible('title')
      ? `<div class="dc-head es-head">${ctx.icon('title', undefined, 'mdi:chart-sankey-variant')}<div ${ctx.at('title', 'dc-title')}>${ctx.text('title', String(c.name || 'Energy flow'))}</div>${switcher}</div>`
      : `<div class="es-head">${switcher}</div>`;
    const wrap = (inner: string, loading = false) =>
      `<div class="${cx('es', loading && 'loading')}">${title}${live ? '' : navRowHtml(ctx, head)}${inner}</div>`;
    const note = (text: string) => wrap(`<div class="es-note">${esc(text)}</div>`);

    let input: SankeyInput | null = null;
    let loading = false;
    let format = (v: number) => energyLabel(v, c.unit ?? 'auto', locale);
    if (live) {
      const r = liveReadings(
        c,
        this.feed.prefs ?? null,
        (id) => watts(hass.states[id]),
        (id) => nameOf(hass.states[id], id),
      );
      if (!r)
        return c.source !== 'manual' && this.feed.prefs === undefined
          ? wrap('<div class="es-skel"></div>')
          : note(
              'No live power sensors yet. Choose them in the card settings (solar, grid, battery, devices) or set up the Energy dashboard with power sensors.',
            );
      input = liveSankeyInput(r, (id) => nameOf(hass.states[id], id));
      format = (w) => powerText(w, locale);
    } else {
      const sources = this.feed.sources(c);
      if (!hasEnergy(sources))
        return c.source !== 'manual' && this.feed.prefs === undefined
          ? wrap('<div class="es-skel"></div>')
          : note(
              'No energy statistics yet. Choose sources in the card settings, or set up the Energy dashboard in Home Assistant.',
            );
      const cur = this.feed.get(hass, sources, period);
      if (!cur.series)
        return cur.failed
          ? note('The energy statistics could not be read. They will be tried again shortly.')
          : wrap(`<div class="es-skel" style="height:${this.chartHeight(view)}px"></div>`);
      input = periodSankeyInput(cur.series, cur.series.buckets.length, (id) =>
        nameOf(hass.states[id], id),
      );
      loading = cur.loading;
    }

    const names = isRecord(c.names)
      ? Object.fromEntries(Object.entries(c.names).filter(([, v]) => typeof v === 'string' && v))
      : {};
    const labels: SankeyLabels = { ...DEFAULT_LABELS, ...names };
    const split = splitDevices(input.devices, input.flows.home, {
      max: c.max_devices ?? 6,
      minShare: clamp(c.min_share ?? 2, 0, 50) / 100,
    });
    const hide = [
      ...(c.hide ?? []),
      ...(Object.keys(NODE_ELEMENT) as SankeyKind[]).filter((k) => !ctx.visible(NODE_ELEMENT[k])),
    ];
    const graph = buildSankey(input.flows, split, labels, hide);
    if (!graph.nodes.length)
      return wrap(
        `<div class="es-note">${live ? 'Nothing is flowing right now.' : 'No energy flowed in this period.'}</div>`,
      );

    const width = Math.max(MIN_WIDTH, view.width - PAD_PX);
    const height = this.chartHeight(view);
    const labelWidth = clamp(width * 0.22, Math.min(74, width * 0.3), 150);
    const narrow = width < 520;
    const layout = layoutSankey(
      graph,
      { width, height },
      {
        nodeWidth: narrow ? 10 : 14,
        gap: narrow ? 8 : 12,
        minBand: 1.5,
        minNode: 26,
        marginLeft: labelWidth,
        marginRight: labelWidth,
        marginTop: HOME_LABEL_ROOM,
        marginBottom: 4,
      },
    );
    const svg = sankeyHtml({
      ctx,
      layout,
      width,
      height,
      supply: supplyOf(graph),
      format,
      highlight: this.highlight,
      drawKey: `${this.feed.period.start}-${live ? 'live' : 'period'}-${this.feed.period.unit}`,
      showPercent: c.show_percent !== false,
      labelWidth,
    });
    return wrap(
      `<div class="sk-wrap">${svg}</div>${c.show_legend === false ? '' : this.footer(ctx, input.flows, format, live, layout.nodes)}`,
      loading,
    );
  }

  private chartHeight(view: View): number {
    const set = this.cfg.chart_height;
    if (typeof set === 'number' && set >= 100) return set;
    return view.width >= 700 ? HEIGHT_WIDE : HEIGHT_NARROW;
  }

  /** One line under the diagram: what the home used and how much of it came from solar and battery. */
  private footer(
    ctx: CardContext,
    f: Flows,
    format: (v: number) => string,
    live: boolean,
    nodes: { id: string; kind: SankeyKind }[],
  ): string {
    if (!ctx.visible('legend')) return '';
    const ss = selfSufficiency(f);
    const sc = selfConsumption(f);
    const dots = nodes
      .filter((n) => n.kind === 'solar' || n.kind === 'grid' || n.kind === 'battery')
      .map(
        (n) =>
          `<span class="es-leg"><span class="es-dot" style="--dc-c:${esc(nodeColor(ctx, n, 0))}"></span>${esc(DEFAULT_LABELS[n.kind as 'solar' | 'grid' | 'battery'])}</span>`,
      )
      .join('');
    const text = `${live ? 'Home using' : 'Home used'} ${format(f.home)}${ss === null ? '' : `, ${percentText(ss)} self-sufficient`}${sc === null ? '' : `, ${percentText(sc)} of solar used at home`}`;
    return `<div ${ctx.at('legend', 'sk-foot')}>${dots}<span>${esc(text)}</span></div>`;
  }
}

defineCard(DoshyEnergySankey);
