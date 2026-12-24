import { SERVICES_SPEC } from '@/features/lovelace/domain/doshy-services.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { pickEntities } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { serviceGroups } from '@/features/lovelace/domain/lovelace-services-groups.utils';
import {
  serviceElements,
  serviceEntityIds,
  serviceGroupConfigs,
  type ServiceItem,
} from '@/features/lovelace/domain/lovelace-services.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { SERVICES_CSS } from '@/features/lovelace/presentation/services-styles.constants';
import {
  servicesHtml,
  type ServicesLayout,
} from '@/features/lovelace/presentation/services-view.utils';

type ServicesConfig = CardConfig & {
  groups?: { name?: string; icon?: string; items?: (string | ServiceItem)[] }[];
  layout?: ServicesLayout;
  show?: string[];
  show_summary?: boolean;
  down_first?: boolean;
  sort?: 'config' | 'name';
  columns?: number;
};

const STUB_ROWS = 4;
const UPTIME_TICK_MS = 60_000;

class DoshyServices extends DoshyBase<ServicesConfig> {
  static override spec = SERVICES_SPEC;

  private ticking = false;

  /** A new card from the picker: one group with up to four real status entities (binary sensors and switches), so it shows something at once. */
  static override getStubConfig(hass?: Hass): Record<string, unknown> {
    const type = `custom:${SERVICES_SPEC.type}`;
    if (!hass) return { type };
    const ids = pickEntities(hass, ['binary_sensor', 'switch'], STUB_ROWS);
    return ids.length
      ? { type, groups: [{ name: 'Services', items: ids.map((entity) => ({ entity })) }] }
      : { type };
  }

  protected override extraCss(): string {
    return SERVICES_CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...serviceEntityIds(this.cfg.groups)];
  }

  /** Each row carries its own actions as hidden element settings `row-N` (the base reads actions by element id). A timestamp uptime is repainted once a minute. */
  protected override onConfig(cfg: ServicesConfig): void {
    this.cfg = { ...cfg, elements: { ...cfg.elements, ...serviceElements(cfg.groups) } };
    this.tick();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.tick();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.ticking = false; // the base cleared its timers
  }

  private tick(): void {
    if (this.ticking || !this.cfg) return;
    if (!serviceGroupConfigs(this.cfg.groups).some((g) => g.items.some((i) => i.uptime))) return;
    this.ticking = true;
    this.every(UPTIME_TICK_MS);
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const groups = serviceGroups(
      c.groups,
      ctx.states,
      { show: c.show?.length ? c.show : undefined, sort: c.sort, down_first: c.down_first },
      Date.now(),
      ctx.env.locale,
    );
    if (!groups.length)
      return '<div class="dc-empty">Add services under "groups": a group has a name and a list of items, each with a status entity.</div>';
    return servicesHtml(ctx, groups, {
      layout: c.layout ?? 'list',
      title: c.name,
      summary: c.show_summary !== false,
      columns: Math.max(0, Math.round(c.columns ?? 0)),
      width: view.width || 360,
    });
  }
}

defineCard(DoshyServices);
