import { createHash } from 'node:crypto';
import { inject, injectable } from 'inversify';
import { MAIN_HOME, MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { guardedCache, type GuardedCache } from '@/core/services/home-assistant/ha-guarded-cache.utils';
import { liveStates, type MirrorSnapshot } from '@/core/services/home-assistant/ha-state-mirror.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import type {
  IHaStatesGateway,
  StatesSnapshot,
} from '@/features/devices/domain/ha-states.gateway.interface';
import { shapeStates } from '@/features/devices/domain/ha-states.utils';
import { expiringMap, type ExpiringMap } from '@/core/utils/expiring-map.utils';

const STATES_TTL_MS = 1000;
const STATES_STALE_MAX_MS = 5 * 60_000;
/** A list kept up to date by events changes all the time: it is shaped (and stringified: 250 KB) at most this often per home. */
const SHAPE_EVERY_MS = 1000;
/** After something was changed the next reads go to REST for this long: the mirror may not have heard the change yet. */
const AFTER_CHANGE_MS = 1500;

/** The ETag also covers the home's id: two homes that happen to report the same list still never validate each other's copy. */
export function snapshotOf(all: unknown, homeId: string = MAIN_HOME): StatesSnapshot {
  const body = JSON.stringify(shapeStates(all));
  return {
    body,
    etag: `"${createHash('sha1').update(homeId).update('\0').update(body).digest('base64url')}"`,
  };
}

/**
 * The last shaped live copy of a home: `live` is the mirror's own snapshot object (a restarted mirror counts versions from the start again, so only identity says it is the same data),
 * `at` when it was shaped, `seenAt` when the mirror last confirmed it. `live` is a weak reference: the mirror drops its list when nobody asks for 5 minutes, and this copy must not keep it alive.
 */
type Shaped = { live: WeakRef<MirrorSnapshot>; at: number; seenAt: number; snap: StatesSnapshot };
type Shared = {
  rest: GuardedCache<StatesSnapshot>;
  shaped: ExpiringMap<Shaped>;
  changedAt: number;
};
// Not `__doshyStatesGuarded`: its `shaped` was a plain Map of strong references, and a hot reload must not meet that object.
const g = globalThis as typeof globalThis & { __doshyStatesShared?: Shared };

@injectable()
export class HaStatesGateway implements IHaStatesGateway {
  // On globalThis so the routes that change things (service, toggle) and the one that reads share it, also across Next dev's hot reloads. One entry per home.
  private readonly state = (g.__doshyStatesShared ??= {
    rest: guardedCache<StatesSnapshot>({
      name: 'states',
      ttlMs: STATES_TTL_MS,
      staleMaxMs: STATES_STALE_MAX_MS,
      maxEntries: MAX_HOMES + 1,
      breaker: { maxMs: 15_000 }, // a dashboard polls every 3 s: probe again soon after Home Assistant is back
    }),
    shaped: expiringMap(MAX_HOMES + 1, STATES_STALE_MAX_MS), // a copy no read confirmed for 5 minutes is never served (lastLive) and is dropped here
    changedAt: 0,
  });

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  snapshot(home: HaHome, req: Request): Promise<StatesSnapshot> {
    const live = Date.now() - this.state.changedAt < AFTER_CHANGE_MS ? null : liveStates(home);
    if (live) {
      this.ha.note(req, home, null); // the mirror is connected: this home answers
      const now = Date.now();
      const hit = this.state.shaped.get(home.id);
      if (hit && (hit.live.deref() === live || now - hit.at < SHAPE_EVERY_MS)) {
        hit.seenAt = now;
        this.state.shaped.set(home.id, hit); // a read that confirms the copy keeps it
        return Promise.resolve(hit.snap);
      }
      const snap = snapshotOf(live.list, home.id);
      this.state.shaped.set(home.id, { live: new WeakRef(live), at: now, seenAt: now, snap });
      return Promise.resolve(snap);
    }
    const fetchHa = this.ha.fetchOf(home);
    const load = async (): Promise<unknown> => {
      try {
        const res = await fetchHa('states');
        if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
        const list: unknown = await res.json();
        this.ha.note(req, home, null);
        return list;
      } catch (e) {
        this.ha.note(req, home, e);
        throw e;
      }
    };
    return this.shared(home.id, load);
  }

  async shared(homeId: string, load: () => Promise<unknown>): Promise<StatesSnapshot> {
    try {
      const { value, staleAt } = await this.state.rest.get(homeId, async () => snapshotOf(await load(), homeId));
      if (staleAt === null) return value;
      const live = this.lastLive(homeId);
      return live && live.staleAt !== undefined && live.staleAt > staleAt ? live : { ...value, staleAt };
    } catch (e) {
      const live = this.lastLive(homeId);
      if (live && !(e instanceof HttpError)) return live; // Home Assistant did not answer: the list the live copy gave last still beats an error
      throw e;
    }
  }

  /** The last list the live copy gave, as a stale answer, while it is young enough. */
  private lastLive(homeId: string): StatesSnapshot | null {
    const kept = this.state.shaped.get(homeId);
    return kept && Date.now() - kept.seenAt <= STATES_STALE_MAX_MS ? { ...kept.snap, staleAt: kept.seenAt } : null;
  }

  forget(): void {
    this.state.rest.clear();
    this.state.changedAt = Date.now(); // the live copy is skipped for a moment; what it held stays as the fallback for an outage
  }
}
