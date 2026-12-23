import { ENERGY_FLOW_SPEC } from '@/features/lovelace/domain/doshy-energy-flow.spec';
import {
  parseFlowConfig,
  type FlowConfig,
} from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import { entityWatts } from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';
import { buildScene } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import {
  buildNodes,
  nodeEntityIds,
  statIdsNeeded,
  type FlowNodeInput,
} from '@/features/lovelace/domain/lovelace-energy-flow-sources.utils';
import {
  STAT_LOOKBACK_MS,
  statWattsOf,
  sumStatWatts,
  type StatRows,
} from '@/features/lovelace/domain/lovelace-energy-flow-stats-power.utils';
import type { EnergyPrefsModel } from '@/features/lovelace/domain/lovelace-energy-prefs.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { statPoints } from '@/features/lovelace/domain/lovelace-series.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { compactHtml } from '@/features/lovelace/presentation/energy-flow-compact.utils';
import {
  diagramHtml,
  orbitHtml,
  type StageInput,
} from '@/features/lovelace/presentation/energy-flow-diagram.utils';
import { legendHtml, statsHtml } from '@/features/lovelace/presentation/energy-flow-parts.utils';
import { sankeyHtml } from '@/features/lovelace/presentation/energy-flow-sankey.utils';
import { ENERGY_FLOW_CSS } from '@/features/lovelace/presentation/energy-flow-styles.constants';
import { fetchEnergyPrefs } from '@/features/lovelace/presentation/energy-prefs.runtime';
import {
  fetchStatisticMetadata,
  fetchStatistics,
} from '@/features/lovelace/presentation/history.runtime';

const GAP_PX = 12;
const DEFAULT_W = 360;
const CHROME_PX = 72;
const MIN_STAGE_W = 260;
const MIN_ORBIT_W = 330;
const RETRY_MS = 60_000;
const REFRESH_MS = 60_000;

/** doshy-energy-flow: an animated flow diagram of a home. Four layouts; nodes from sensors and/or the Energy dashboard; particles follow the power (full tier only). */
class DoshyEnergyFlow extends DoshyBase<CardConfig> {
  static override spec = ENERGY_FLOW_SPEC;

  private flow!: FlowConfig;
  private prefs: EnergyPrefsModel | null = null;
  private prefsAskedAt = 0;
  private prefsBusy = false;
  private nodes: FlowNodeInput[] = [];
  private readonly statW = new Map<string, number>();
  private statAskedAt = 0;
  private statBusy = false;
  private statKey = '';
  private timer = false;

  protected override extraCss(): string {
    return ENERGY_FLOW_CSS;
  }

  protected override onConfig(cfg: CardConfig): void {
    this.flow = parseFlowConfig(cfg);
    this.nodes = buildNodes(this.flow, this.prefs);
    this.statKey = '';
  }

  protected override entityIds(): string[] {
    const flow = parseFlowConfig(this.cfg);
    const own = nodeEntityIds(buildNodes(flow, this.prefs));
    return [...super.entityIds(), ...own];
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.flow;
    const nodes = this.nodes;
    const head = this.head(ctx);
    if (!nodes.length) return `${head}${this.emptyNote()}`;
    const getWatts = (id: string) => entityWatts(ctx.st(id));
    const scene = buildScene(c, nodes, {
      getWatts,
      statWatts: (ids) => sumStatWatts(this.statW, ids),
      getNumber: (id) => numberOf(ctx.st(id)),
    });
    const width = (view.width || DEFAULT_W) - 2 * GAP_PX;
    const s: StageInput = {
      width,
      minHeight: Math.max(0, Number(this.cfg.height) || 0) - CHROME_PX,
      animated: view.animated,
      locale: ctx.env.locale,
    };
    // a diagram needs about 260 px for its discs and labels (an orbit 330): a narrower card (a half width card on a phone) shows the chips of the compact layout instead
    const body =
      c.layout === 'compact' || width < (c.layout === 'orbit' ? MIN_ORBIT_W : MIN_STAGE_W)
        ? compactHtml(ctx, c, scene, view.animated, s.locale)
        : c.layout === 'sankey_live'
          ? sankeyHtml(ctx, c, scene, s, s.locale)
          : c.layout === 'orbit'
            ? orbitHtml(ctx, c, scene, s)
            : diagramHtml(ctx, c, scene, s);
    return `${head}${body}${statsHtml(ctx, c, scene, s.locale)}${legendHtml(ctx, c, scene)}`;
  }

  private head(ctx: CardContext): string {
    if (!this.cfg.name && !this.cfg.icon) return '';
    if (!ctx.visible('title')) return '';
    const icon = this.cfg.icon ? ctx.icon('title', undefined, this.cfg.icon) : '';
    return `<div class="dc-head ef-title">${icon}<div ${ctx.at('title', 'dc-title')}>${ctx.text('title', String(this.cfg.name ?? ''))}</div></div>`;
  }

  private emptyNote(): string {
    const c = this.flow;
    if (c.source === 'energy_dashboard' && !this.prefs) {
      const failed = this.prefsAskedAt > 0 && !this.prefsBusy;
      return `<div class="ef-empty">${failed ? 'The Energy dashboard preferences could not be read. Set the sensors in this card instead.' : 'Reading the Energy dashboard...'}</div>`;
    }
    return `<div class="ef-empty">${esc(c.source === 'energy_dashboard' ? 'The Energy dashboard has no sources yet. Set them up in Settings, Dashboards, Energy, or set sensors in this card.' : 'Choose solar, grid, battery or home power sensors in the card editor.')}</div>`;
  }

  protected override afterPaint(ctx: CardContext): void {
    const hass = this.hass;
    if (!hass) return;
    if (!this.timer) {
      this.timer = true;
      this.every(REFRESH_MS);
    }
    const now = Date.now();
    if (
      this.flow.source === 'energy_dashboard' &&
      !this.prefs &&
      !this.prefsBusy &&
      now - this.prefsAskedAt > RETRY_MS
    ) {
      this.prefsBusy = true;
      this.prefsAskedAt = now;
      void fetchEnergyPrefs(hass).then((p) => {
        this.prefsBusy = false;
        if (!p) return this.requestPaint();
        this.prefs = p;
        this.setConfig(this.cfg);
      });
    }
    const ids = statIdsNeeded(this.nodes, (id) => entityWatts(ctx.st(id)));
    const key = ids.join('|');
    if (
      !ids.length ||
      this.statBusy ||
      (key === this.statKey && now - this.statAskedAt < REFRESH_MS)
    )
      return;
    this.statBusy = true;
    this.statKey = key;
    this.statAskedAt = now;
    void this.loadStats(ids, now).finally(() => {
      this.statBusy = false;
    });
  }

  private async loadStats(ids: string[], now: number): Promise<void> {
    const hass = this.hass;
    if (!hass) return;
    try {
      const [answer, meta] = await Promise.all([
        fetchStatistics(hass, ids, now - STAT_LOOKBACK_MS, now, '5minute', ['change']),
        fetchStatisticMetadata(hass, ids).catch(() => ({}) as Record<string, { unit?: string }>),
      ]);
      const rows: StatRows = Object.fromEntries(
        ids.map((id) => [
          id,
          { points: statPoints(answer, id, 'change'), unit: meta[id]?.unit ?? 'kWh' },
        ]),
      );
      let changed = false;
      for (const id of ids) {
        const w = statWattsOf(rows, id, now);
        if (w !== null && this.statW.get(id) !== w) {
          this.statW.set(id, w);
          changed = true;
        }
      }
      if (changed) this.requestPaint();
    } catch (e) {
      console.warn('doshy-energy-flow: statistics unavailable', e);
    }
  }
}

defineCard(DoshyEnergyFlow);
