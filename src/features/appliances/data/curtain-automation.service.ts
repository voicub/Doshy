// The dawn rule for the sun-blocking curtains, running on the dashboard server so it works with no browser open. Every minute it reads the
// home plan (the server's default plan; other plans are ignored, because copies would share cover entities and double-command), and for each window curtain with a linked sun-blocking cover (and the rule on) asks
// src/features/appliances/domain/curtain-auto.utils.ts what to do. It only ever calls `cover.close_cover` / `cover.open_cover` on that cover, through the same validated path as POST /api/ha/service
// (the gateway). Started once from src/instrumentation.ts. What it remembers, and the last thing it did per curtain, lives in the settings table (the repository).
import { inject, injectable } from 'inversify';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { errorMessage } from '@/core/utils/guards.utils';
import { APPLIANCES_TYPES } from '@/features/appliances/domain/appliances.types';
import { decide, type CoverReading, type SunReading } from '@/features/appliances/domain/curtain-auto.utils';
import { FIRST_TICK_MS } from '@/features/appliances/domain/curtain-automation.constants';
import type { ICurtainHomeGateway } from '@/features/appliances/domain/curtain-automation.gateway.interface';
import { emptyCurtainCache, type CurtainCache } from '@/features/appliances/domain/curtain-automation.model';
import type { ICurtainAutomationRepository } from '@/features/appliances/domain/curtain-automation.repository.interface';
import type {
  ICurtainAutomationService,
  TickOutcome,
} from '@/features/appliances/domain/curtain-automation.service.interface';
import {
  automationOff,
  curtainsOf,
  nextDelay,
} from '@/features/appliances/domain/curtain-automation.utils';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import type { IPlansRepository } from '@/features/plans/domain/plans.repository.interface';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

// Next dev re-evaluates modules on hot reload: the one loop lives on globalThis so a reload can never start a second one.
type Loop = { timer: NodeJS.Timeout | undefined; stopped: boolean };
const g = globalThis as typeof globalThis & { __houseyCurtainAuto?: Loop };

@injectable()
export class CurtainAutomationService implements ICurtainAutomationService {
  /** The clock of the rule (days and times are local); tests replace it. */
  now: () => Date = () => new Date();

  constructor(
    @inject(PLANS_TYPES.DashboardsRepository) private readonly dashboards: IDashboardsRepository,
    @inject(PLANS_TYPES.PlansRepository) private readonly plans: IPlansRepository,
    @inject(APPLIANCES_TYPES.CurtainAutomationRepository) private readonly memory: ICurtainAutomationRepository,
    @inject(APPLIANCES_TYPES.CurtainHomeGateway) private readonly homes: ICurtainHomeGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly log: ILoggerService,
  ) {}

  isRunning(): boolean {
    return !!g.__houseyCurtainAuto && !g.__houseyCurtainAuto.stopped;
  }

  start(firstTickMs: number = FIRST_TICK_MS): boolean {
    if (this.isRunning()) return false;
    if (automationOff()) {
      this.log.info('curtain automation: off (HOUSEY_AUTOMATION=off)');
      return false;
    }
    if (!this.homes.configured()) {
      this.log.info('curtain automation: not started, Home Assistant is not set up (HA_URL / HA_TOKEN)');
      return false;
    }
    const loop: Loop = { timer: undefined, stopped: false };
    g.__houseyCurtainAuto = loop;
    const cache = emptyCurtainCache();
    let failures = 0;
    const run = async () => {
      const outcome = await this.tick(cache);
      if (loop.stopped) return;
      failures = outcome === 'error' ? failures + 1 : 0;
      loop.timer = setTimeout(run, nextDelay(failures));
      loop.timer.unref();
    };
    loop.timer = setTimeout(run, firstTickMs);
    loop.timer.unref();
    this.log.info('curtain automation: running (looks at the sun every minute; only acts on sun-blocking curtains linked to a cover)');
    return true;
  }

  stop(): void {
    const loop = g.__houseyCurtainAuto;
    if (!loop) return;
    loop.stopped = true;
    clearTimeout(loop.timer);
    g.__houseyCurtainAuto = undefined;
  }

  async tick(cache: CurtainCache = emptyCurtainCache()): Promise<TickOutcome> {
    try {
      if (!this.homes.configured()) return 'idle';
      const id = this.dashboards.defaultId(SHARED_SCOPE);
      const rev = this.plans.getPlanRev(SHARED_SCOPE, id);
      if (id !== cache.id || rev !== cache.rev) {
        const plan = rev === null ? null : this.plans.getPlan(SHARED_SCOPE, id);
        cache.id = id;
        cache.rev = rev;
        cache.curtains = plan ? curtainsOf(plan.json) : [];
      }
      if (!cache.curtains.length) return 'idle';

      // the home the home plan shows (its curtains' covers live there); another plan's home is never asked
      const link = this.homes.connect(id);
      if (!link) return 'idle';
      const seen = await link.read(['sun.sun', ...cache.curtains.map((c) => c.entity)]);
      const sunRaw = seen.get('sun.sun');
      const sun: SunReading | undefined = sunRaw && {
        state: sunRaw.state,
        elevation: num(sunRaw.attributes.elevation),
        rising: typeof sunRaw.attributes.rising === 'boolean' ? sunRaw.attributes.rising : undefined,
      };
      const store = this.memory.load(SHARED_SCOPE);
      const keep = cache.curtains.map((c) => c.id);
      let outcome: TickOutcome = 'ok';

      for (const c of cache.curtains) {
        const now = this.now();
        const coverRaw = seen.get(c.entity);
        const cover: CoverReading | undefined = coverRaw && {
          state: coverRaw.state,
          current_position: num(coverRaw.attributes.current_position),
        };
        const entry = store.items[c.id] ?? { memory: {} };
        const d = decide({ now, sun, cover, rule: c.rule, memory: entry.memory });
        if (d.action === 'none') {
          store.items[c.id] = {
            memory: d.memory,
            last: d.log ? { at: now.getTime(), action: 'skip', why: d.why } : entry.last,
          };
          if (d.log) this.log.info(`curtain automation: ${c.entity}: ${d.why}`);
          continue;
        }
        // Remember first, call second: if the database fails here nothing is sent, and a call that is repeated after an error cannot happen twice.
        store.items[c.id] = { memory: d.memory, last: entry.last };
        this.memory.save(SHARED_SCOPE, store, keep);
        const r = await link.command(d.action, c.entity);
        if (r.ok) {
          store.items[c.id] = { memory: d.memory, last: { at: now.getTime(), action: d.action, why: d.why } };
          this.log.info(`curtain automation: ${d.action === 'close' ? 'closed' : 'opened'} ${c.entity}: ${d.why}`);
        } else {
          outcome = 'error';
          store.items[c.id] = {
            memory: d.ifFailed,
            last: { at: now.getTime(), action: 'skip', why: `Could not ${d.action} the curtain: ${r.error}` },
          };
          this.log.error(`curtain automation: could not ${d.action} ${c.entity}: ${r.error}`);
        }
      }
      this.memory.save(SHARED_SCOPE, store, keep);
      return outcome;
    } catch (e) {
      this.log.error(`curtain automation: ${errorMessage(e)}`);
      return 'error';
    }
  }
}
