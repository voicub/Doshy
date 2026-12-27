// A live copy of one home's entity list, kept by Home Assistant's `state_changed` events over the shared WebSocket (src/core/services/home-assistant/ha-ws-session.utils.ts)
// instead of a REST /api/states every second. The first `liveStates` call starts it; the callers fall back to REST while it answers null.
import { isRecord } from '@/core/utils/guards.utils';
import { HaWebSocket, allowHome, type HaHome } from './ha-server.utils';
import { sessionFor, sharedWsEnabled } from './ha-ws-pool.utils';
import type { HaWsSession } from './ha-ws-session.utils';
import type { SocketFactory } from './ha-ws-socket.utils';

/** `list` is in the shape of HA's REST /api/states; `version` changes with every applied change; `syncedAt` is when the last full list was read. */
export type MirrorSnapshot = { list: readonly unknown[]; version: number; syncedAt: number };

const RESYNC_MS = 5 * 60_000; // events can be missed (a dropped event, a clock jump): the full list is read again
const STALE_MS = 6 * 60_000; // a copy whose last full list is older than this is not served
const UNUSED_MS = 5 * 60_000; // nobody asked for this long: unsubscribe and drop the data
const RETRY_MS = 30_000; // after a failed start or sync
const SYNC_TIMEOUT_MS = 30_000; // the full list of a big home is large
const SYNC_FAILURE = 'Home Assistant could not list its states';
const SUBSCRIPTION = { type: 'subscribe_events', event_type: 'state_changed' } as const;

type State = Record<string, unknown>;
const isOlder = (a: unknown, b: unknown): boolean =>
  typeof a === 'string' && typeof b === 'string' && a < b; // ISO times of one zone compare as text

class StateMirror {
  private map = new Map<string, State>(); // a Map keeps HA's order (a changed entity keeps its place)
  private version = 0;
  private snap: MirrorSnapshot | null = null;
  private synced = false; // false from every (re)connect until its full list arrived
  private syncedAt = 0;
  private nextSyncAt = 0;
  private retryAt = 0;
  private buffer: State[] | null = null; // the events that arrive while the full list is on its way
  private unsub: (() => void) | null = null;
  private starting = false;
  private dead = false;
  private lastUse = 0;
  private timer?: NodeJS.Timeout;

  constructor(
    readonly session: HaWsSession,
    private readonly allow: () => Promise<void>,
    private readonly onStop: () => void,
  ) {}

  /** Counts as use: starts the mirror, or reads the full list again when it is due. */
  use(): void {
    const now = (this.lastUse = Date.now());
    if (!this.unsub) void this.start(now);
    else if (this.session.status === 'ready' && !this.buffer && now >= this.nextSyncAt)
      void this.sync();
  }

  read(): MirrorSnapshot | null {
    if (!this.synced || this.session.status !== 'ready' || Date.now() - this.syncedAt > STALE_MS)
      return null;
    if (this.snap?.version !== this.version)
      this.snap = { list: [...this.map.values()], version: this.version, syncedAt: this.syncedAt };
    return this.snap;
  }

  /** For good: unsubscribes and drops the data. */
  stop(): void {
    this.dead = true;
    clearTimeout(this.timer);
    this.unsub?.();
    this.unsub = null;
    this.map = new Map();
    this.snap = this.buffer = null;
    this.synced = false;
    this.onStop();
  }

  private async start(now: number): Promise<void> {
    if (this.starting || now < this.retryAt) return;
    this.starting = true;
    try {
      await this.allow(); // an extra home's address is checked before anything connects to it
    } catch {
      this.retryAt = Date.now() + RETRY_MS;
      return;
    } finally {
      this.starting = false;
    }
    if (this.dead) return;
    this.unsub = this.session.subscribe(
      SUBSCRIPTION,
      (event) => this.onEvent(event),
      () => {
        this.synced = false;
        void this.sync();
      },
    );
    this.watchUse(UNUSED_MS);
  }

  private watchUse(ms: number): void {
    this.timer = setTimeout(() => {
      const unused = Date.now() - this.lastUse;
      if (unused >= UNUSED_MS) this.stop();
      else this.watchUse(UNUSED_MS - unused);
    }, ms);
    this.timer.unref();
  }

  private onEvent(event: unknown): void {
    const data = isRecord(event) ? event.data : null;
    if (!isRecord(data)) return;
    if (this.buffer) this.buffer.push(data);
    else this.apply(data, false);
  }

  /** `guarded`: an event that was buffered while the full list was read; one older than the entity in the list is not applied. */
  private apply(data: State, guarded: boolean): void {
    const id = data.entity_id;
    const next = data.new_state;
    if (typeof id !== 'string') return;
    const cur = this.map.get(id);
    if (next === null) {
      if (
        !cur ||
        (guarded &&
          isRecord(data.old_state) &&
          isOlder(data.old_state.last_updated, cur.last_updated))
      )
        return;
      this.map.delete(id);
    } else if (isRecord(next)) {
      if (guarded && cur && isOlder(next.last_updated, cur.last_updated)) return;
      this.map.set(id, next);
    } else return;
    this.version++;
  }

  private async sync(): Promise<void> {
    const mine: State[] = [];
    this.buffer = mine;
    try {
      const raw = await this.session.command({ type: 'get_states' }, SYNC_FAILURE, SYNC_TIMEOUT_MS);
      if (this.buffer !== mine) return; // a newer sync took over, or the mirror was stopped
      if (!Array.isArray(raw)) throw new Error(SYNC_FAILURE);
      const next = new Map<string, State>();
      for (const s of raw)
        if (isRecord(s) && typeof s.entity_id === 'string') next.set(s.entity_id, s);
      this.map = next;
      this.version++;
      this.synced = true;
      this.syncedAt = Date.now();
      this.nextSyncAt = this.syncedAt + RESYNC_MS;
    } catch {
      if (this.buffer !== mine) return;
      this.nextSyncAt = Date.now() + RETRY_MS; // the copy stays as it is; the next use tries again
    }
    this.buffer = null;
    for (const data of mine) this.apply(data, true);
  }
}

// On globalThis, like the shared sessions: a Next dev hot reload must not orphan a running mirror.
const holder = globalThis as typeof globalThis & { __doshyHaMirrors?: Map<string, StateMirror> };
const mirrors = (): Map<string, StateMirror> => (holder.__doshyHaMirrors ??= new Map());
const keyOf = (home: HaHome): string => `${home.baseUrl}\n${home.token}`;

/**
 * The live copy of this home's entities, or null when it cannot be served yet (the first call starts it in the background; also while the WebSocket is down,
 * the first list is not in, the last full list is older than 6 minutes, or `DOSHY_HA_SHARED_WS=off`): the caller reads REST then.
 */
export function liveStates(home: HaHome, WS: SocketFactory = HaWebSocket): MirrorSnapshot | null {
  if (!sharedWsEnabled()) return null;
  const all = mirrors();
  const key = keyOf(home);
  const session = sessionFor(home.baseUrl, home.token, WS);
  let mirror = all.get(key);
  if (mirror?.session !== session) {
    mirror?.stop(); // its session was replaced or closed
    const fresh: StateMirror = new StateMirror(
      session,
      () => allowHome(home),
      () => {
        if (all.get(key) === fresh) all.delete(key);
      },
    );
    all.set(key, (mirror = fresh));
  }
  mirror.use();
  return mirror.read();
}

/** Like `liveStates`, but never starts a mirror and does not count as use: a server loop reads the live copy only while a page keeps it alive, else it reads REST. */
export function peekLiveStates(home: HaHome): MirrorSnapshot | null {
  return sharedWsEnabled() ? (mirrors().get(keyOf(home))?.read() ?? null) : null;
}

/** Stops and forgets every mirror (tests). */
export function resetStateMirrors(): void {
  const all = mirrors();
  for (const m of all.values()) m.stop();
  all.clear();
}
