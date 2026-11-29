import { vi } from 'vitest';
import type { HaFetch, HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HomeAssistantService } from '@/core/services/home-assistant/home-assistant.service';
import { CurtainAutomationService } from '@/features/appliances/data/curtain-automation.service';
import { SettingsService } from '@/core/services/db/settings.service';
import { CurtainAutomationSqliteRepository } from '@/features/appliances/data/curtain-automation.sqlite.repository';
import { CurtainHomeGateway } from '@/features/appliances/data/curtain-home.gateway';
import { emptyCurtainCache } from '@/features/appliances/domain/curtain-automation.model';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { openPlansRepositories } from '@test/features/plans/data/plans.sqlite.repository.harness';

/** The plan every database starts with: also the default (home) plan. */
export const HOME = 1;

/** A window curtain of a plan: a sheer layer on `cover.sheer` and a sun-blocking one on `cover.blind`, unless `over` says otherwise. */
export const curtainItem = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  kind: 'lv_sheer_curtain_door',
  x: 0,
  y: 0,
  rot: 0,
  w: 1,
  d: 0.1,
  h: 2.4,
  entity: 'cover.sheer',
  params: { blackoutEntity: 'cover.blind' },
  ...over,
});
export const planWith = (items: unknown[]) => JSON.stringify({ walls: [], openings: [], rooms: [], items });

const entityOf = (body: unknown) =>
  body && typeof body === 'object' && 'entity_id' in body && typeof body.entity_id === 'string' ? body.entity_id : '';

type SunState = { state: string; attributes: Record<string, unknown> };

/** A fake Home Assistant: a sun, covers, and a record of every request. Nothing here can reach the network. */
export class FakeHaServer {
  sun: SunState | undefined = { state: 'below_horizon', attributes: { elevation: -30, rising: true } };
  covers: Record<string, string>;
  readonly calls: { path: string; method: string; body: unknown }[] = [];
  down = false;
  refuse = false;
  /** When set, answers every request instead (a broken Home Assistant). */
  override: HaFetch | undefined;

  constructor(covers: Record<string, string> = { 'cover.blind': 'open' }) {
    this.covers = { ...covers };
  }

  readonly ha: HaFetch = async (path, init) => {
    if (this.override) return this.override(path, init);
    this.calls.push({ path, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (this.down) throw new Error('fetch failed');
    if (path === 'states') return Response.json(this.states());
    const single = /^states\/(.+)$/.exec(path);
    if (single) {
      const s = this.states().find((e) => e.entity_id === single[1]);
      return s ? Response.json(s) : new Response('not found', { status: 404 });
    }
    const m = /^services\/cover\/(close|open)_cover$/.exec(path);
    if (!m || init?.method !== 'POST') return new Response('no', { status: 404 });
    if (this.refuse) return new Response('no', { status: 500 });
    this.covers[entityOf(JSON.parse(String(init.body)))] = m[1] === 'close' ? 'closed' : 'open';
    return Response.json([]);
  };

  /** The service calls received, as `'services/cover/close_cover cover.blind'`. */
  services(): string[] {
    return this.calls.filter((c) => c.method === 'POST').map((c) => `${c.path} ${entityOf(c.body)}`);
  }

  private states(): Record<string, unknown>[] {
    const list: Record<string, unknown>[] = [{ entity_id: 'light.kitchen', state: 'on', attributes: {} }];
    if (this.sun) list.push({ entity_id: 'sun.sun', ...this.sun });
    for (const [id, state] of Object.entries(this.covers))
      list.push({ entity_id: id, state, attributes: state === 'open' ? { current_position: 100 } : {} });
    return list;
  }
}

/** The real Home Assistant service (allowlist and all) with the network replaced by the fake: it also records which home was asked for. */
export class TestHomeAssistantService extends HomeAssistantService {
  readonly homes: string[] = [];

  constructor(private readonly server: FakeHaServer) {
    super();
  }

  override fetchOf(home: HaHome): HaFetch {
    this.homes.push(home.id);
    return this.server.ha;
  }
}

/**
 * The dawn rule on real SQLite (plans, settings), the real Home Assistant gateway on a fake Home Assistant and a clock you move. The environment holds a
 * built-in home for the rig's lifetime (`vi.unstubAllEnvs()` after the test puts it back). `items` null = the home plan has no working plan yet.
 */
export class CurtainRig {
  readonly plans = openPlansRepositories();
  readonly h: FakeHaServer;
  readonly ha: TestHomeAssistantService;
  readonly memory: CurtainAutomationSqliteRepository;
  readonly logger = new FakeLoggerService();
  readonly service: CurtainAutomationService;
  /** The rig's own cache, like the running loop's. */
  readonly cache = emptyCurtainCache();
  private clock = new Date(2026, 5, 10, 3, 0);

  constructor(
    items: unknown[] | null = [curtainItem('c1')],
    covers?: Record<string, string>,
    dashboards?: IDashboardsRepository,
  ) {
    vi.stubEnv('HA_URL', 'http://ha.test:8123');
    vi.stubEnv('HA_TOKEN', 'test-token');
    if (items) this.plans.plans.putPlan(this.plans.scope, HOME, { json: planWith(items), baseRev: 0, format: 1 });
    const database = new FakeDatabaseService(this.plans.db);
    this.memory = new CurtainAutomationSqliteRepository(database, new SettingsService());
    this.h = new FakeHaServer(covers);
    this.ha = new TestHomeAssistantService(this.h);
    const gateway = new CurtainHomeGateway(database, this.ha);
    this.service = new CurtainAutomationService(dashboards ?? this.plans.dashboards, this.plans.plans, this.memory, gateway, this.logger);
    this.service.now = () => this.clock;
  }

  get db() {
    return this.plans.db;
  }
  get scope() {
    return this.plans.scope;
  }
  get dashboards() {
    return this.plans.dashboards;
  }
  get repo() {
    return this.plans.plans;
  }

  errors(): string[] {
    return this.logger.of('error').map((e) => e.message);
  }

  /** Moves the fake clock without looking. */
  at(date: Date): void {
    this.clock = date;
  }

  /** Moves the fake clock to day/time with the sun at `elevation`, and looks once. */
  async look(day: number, hh: number, mm: number, elevation: number, rising: boolean) {
    this.clock = new Date(2026, 5, day, hh, mm);
    this.h.sun = { state: elevation >= 0 ? 'above_horizon' : 'below_horizon', attributes: { elevation, rising } };
    return this.service.tick(this.cache);
  }

  cleanup(): void {
    this.service.stop();
    this.plans.cleanup();
  }
}
