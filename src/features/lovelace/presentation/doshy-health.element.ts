import { HEALTH_SPEC } from '@/features/lovelace/domain/doshy-health.spec';
import {
  discoverHealth,
  METRIC_BY_ID,
  peopleIn,
  type HealthDiscovery,
  type HealthGoals,
  type MetricId,
  type UnitSystem,
} from '@/features/lovelace/domain/health.adapter';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  goalsOf,
  healthStates,
  overridesOf,
  peopleOf,
  personRefsOf,
  registryOf,
  unitSystemOf,
  VARIANTS,
  type Variant,
} from '@/features/lovelace/domain/lovelace-health-config.utils';
import {
  goalText,
  metricsFor,
  personView,
  type PersonView,
} from '@/features/lovelace/domain/lovelace-health-model.utils';
import {
  trendOf,
  type TrendPeriod,
  type TrendView,
} from '@/features/lovelace/domain/lovelace-health-trend.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import { DoshyBase, type CardConfig } from '@/features/lovelace/presentation/doshy-base.element';
import { SeriesLoader } from '@/features/lovelace/presentation/gauge-history.runtime';
import { HEALTH_CSS } from '@/features/lovelace/presentation/health-styles.constants';
import { healthHtml, type HealthModel } from '@/features/lovelace/presentation/health-view.utils';

type HealthConfig = CardConfig & {
  variant?: string;
  layout?: string;
  metrics?: string[];
  period?: string;
  units?: string;
  hide_values?: boolean;
};

/** the minute tick keeps "Updated 4 min ago" honest */
const CLOCK_MS = 60_000;
/** history of a week or a month changes slowly: ask again after this long */
const HISTORY_REFRESH_MS = 10 * 60_000;
/** values revealed by a tap hide again after this long */
const REVEAL_MS = 60_000;
/** the health search reads every state: repeat it only when the entities, the config or the registries change, else after this long */
const DISCOVERY_MS = 5 * 60_000;

type DiscoveryCache = {
  key: string;
  count: number;
  entities: unknown;
  devices: unknown;
  at: number;
  value: HealthDiscovery;
};

class DoshyHealth extends DoshyBase<HealthConfig> {
  static override spec = HEALTH_SPEC;

  private loader = new SeriesLoader(() => this.requestPaint());
  private loaded = false;
  private readonly revealed = new Set<string>();
  private readonly revealTimers = new Map<string, number>();
  private readonly failedPictures = new Set<string>();
  private cache: DiscoveryCache | null = null;
  private watchKey = '';

  constructor() {
    super();
    this.shell.addEventListener('click', (e) => this.onClick(e));
    this.shell.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        const src = img instanceof HTMLImageElement ? img.getAttribute('src') : null;
        if (src) {
          this.failedPictures.add(src);
          this.requestPaint();
        }
      },
      true,
    );
  }

  protected override extraCss(): string {
    return HEALTH_CSS;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(CLOCK_MS);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.revealTimers.forEach((t) => window.clearTimeout(t));
    this.revealTimers.clear();
    this.revealed.clear();
  }

  // ---- watching ------------------------------------------------------------------------------------------------------------------

  /** the people, and every entity the health search found for them: a change in any repaints. Known after the first paint (discovery needs `hass`). */
  protected override entityIds(): string[] {
    const mine = peopleOf(this.cfg);
    const found =
      this.cache?.value.people
        .filter((p) => mine.includes(p.person.entity))
        .flatMap((p) => Object.values(p.metrics).map((m) => m?.entity)) ?? [];
    return [...super.entityIds(), ...mine, ...found].filter(
      (x): x is string => typeof x === 'string' && x !== '',
    );
  }

  // ---- privacy: tap to reveal --------------------------------------------------------------------------------------------------

  private onClick(e: Event): void {
    const btn = (e.target as Element | null)?.closest<HTMLElement>('[data-reveal]');
    const id = btn?.dataset.reveal;
    if (!id) return;
    window.clearTimeout(this.revealTimers.get(id));
    if (this.revealed.has(id)) {
      this.revealed.delete(id);
      this.revealTimers.delete(id);
    } else {
      this.revealed.add(id);
      this.revealTimers.set(
        id,
        window.setTimeout(() => {
          this.revealed.delete(id);
          this.revealTimers.delete(id);
          this.requestPaint();
        }, REVEAL_MS),
      );
    }
    this.requestPaint();
  }

  // ---- discovery -----------------------------------------------------------------------------------------------------------------

  private discover(hass: Hass, ids: string[]): HealthDiscovery {
    const withReg = hass as Hass & { devices?: unknown };
    const key = `${ids.join(',')}|${JSON.stringify(this.cfg.overrides ?? [])}`;
    const count = Object.keys(hass.states).length;
    const c = this.cache;
    const now = Date.now();
    if (
      c &&
      c.key === key &&
      c.count === count &&
      c.entities === hass.entities &&
      c.devices === withReg.devices &&
      now - c.at < DISCOVERY_MS
    )
      return c.value;
    const states = healthStates(hass.states);
    // everybody in the home takes part: a person alone in the search would be handed every sensor nobody else claims
    const others = peopleIn(states).filter((p) => !ids.includes(p.entity));
    const value = discoverHealth(
      states,
      registryOf(hass),
      [...personRefsOf(hass.states, ids), ...others],
      overridesOf(this.cfg, ids),
    );
    this.cache = { key, count, entities: hass.entities, devices: withReg.devices, at: now, value };
    const watch = this.entityIds().join(',');
    if (watch !== this.watchKey) {
      this.watchKey = watch;
      queueMicrotask(() => this.setConfig(this.cfg)); // watch what was found (the watch list is read when the config is set)
    }
    return value;
  }

  // ---- history (trend and sleep) --------------------------------------------------------------------------------------------------

  /** History is fetched only for people whose values are showing, and only for the metrics the variant plots. */
  private plots(
    hass: Hass,
    people: PersonView[],
    variant: Variant,
    cfg: { period: TrendPeriod; system: UnitSystem; goals: HealthGoals; height: number },
  ): { trends: Record<string, TrendView>; status: HealthModel['history'] } {
    if (variant !== 'trend' && variant !== 'sleep') return { trends: {}, status: 'ready' };
    const asked = Array.isArray(this.cfg.metrics) ? (this.cfg.metrics as MetricId[]) : [];
    const metrics =
      variant === 'sleep' ? (['sleep'] as MetricId[]) : [...metricsFor('trend', asked)];
    const wanted = people
      .filter((p) => !p.hidden)
      .flatMap((p) =>
        metrics.flatMap((m) =>
          p.byMetric[m]?.live ? [{ p, m, entity: p.byMetric[m]?.entity ?? '' }] : [],
        ),
      );
    if (!wanted.length) {
      // nobody's values are showing (hidden again): forget the history this card held
      if (this.loaded) this.loader = new SeriesLoader(() => this.requestPaint());
      this.loaded = false;
      return { trends: {}, status: 'ready' };
    }
    this.loaded = true;
    this.loader.ensure(
      hass,
      { ids: [...new Set(wanted.map((w) => w.entity))], period: cfg.period, source: 'history' },
      HISTORY_REFRESH_MS,
    );
    const now = Date.now();
    const trends: Record<string, TrendView> = {};
    for (const { p, m, entity } of wanted) {
      const ring = p.summary.rings.find((r) => r.metric === m);
      const goal = cfg.goals[m] ?? ring?.goal ?? METRIC_BY_ID[m].goal;
      const unit = hass.states[entity]?.attributes.unit_of_measurement;
      trends[`${p.id}|${m}`] = trendOf({
        metric: m,
        entity,
        points: this.loader.points(entity),
        unit: typeof unit === 'string' ? unit : undefined,
        period: cfg.period,
        system: cfg.system,
        now,
        ...(goal ? { goal } : {}),
        height: cfg.height,
        locale: hass.locale?.language ?? hass.language,
      });
    }
    return {
      trends,
      status: this.loader.failed ? 'failed' : this.loader.ready ? 'ready' : 'loading',
    };
  }

  // ---- painting ------------------------------------------------------------------------------------------------------------------

  protected override content(ctx: CardContext): string {
    const hass = this.hass;
    const cfg = this.cfg;
    const ids = peopleOf(cfg);
    const variant: Variant = (VARIANTS as readonly string[]).includes(cfg.variant ?? '')
      ? (cfg.variant as Variant)
      : 'rings';
    const empty: HealthModel = {
      people: [],
      variant,
      layout: 'row',
      trends: {},
      history: 'ready',
      revealable: false,
      failed: this.failedPictures,
      sleepGoal: {},
    };
    if (!hass || !ids.length) return healthHtml(ctx, cfg, empty);
    const system = unitSystemOf(cfg.units, hass.config?.unit_system?.length);
    const goals = goalsOf(cfg);
    const asked = Array.isArray(cfg.metrics) ? (cfg.metrics as MetricId[]) : [];
    const hide = cfg.hide_values === true;
    const states = healthStates(hass.states);
    const now = Date.now();
    const disc = this.discover(hass, ids);
    const people = ids
      .flatMap((id) => disc.people.find((p) => p.person.entity === id) ?? [])
      .map((health) =>
        personView(
          { health, states, person: hass.states[health.person.entity], loose: disc.unassigned },
          {
            system,
            goals,
            now,
            variant,
            metrics: asked,
            hidden: hide && !this.revealed.has(health.person.entity),
          },
        ),
      );
    const period: TrendPeriod = cfg.period === 'month' ? 'month' : 'week';
    const plots = this.plots(hass, people, variant, {
      period,
      system,
      goals,
      height: Number(cfg.graph_height) || 64,
    });
    const sleepGoal = Object.fromEntries(
      people.flatMap((p) => {
        const r = p.summary.rings.find((x) => x.metric === 'sleep');
        return r ? [[p.id, goalText('sleep', r.goal, system)]] : [];
      }),
    );
    return healthHtml(ctx, cfg, {
      people,
      variant,
      layout: cfg.layout === 'stack' ? 'stack' : 'row',
      trends: plots.trends,
      history: plots.status,
      revealable: hide,
      failed: this.failedPictures,
      sleepGoal,
    });
  }
}

defineCard(DoshyHealth);
