// The shared WebSocket sessions, one per Home Assistant and token. `DOSHY_HA_SHARED_WS=off` switches them (and the state mirror) off: one WebSocket per command, REST for the states.
import { MAX_HOMES } from './ha-connections.utils';
import { HaWsSession } from './ha-ws-session.utils';
import type { SocketFactory } from './ha-ws-socket.utils';

/** Read at call time, so it can be flipped without a restart of a test or a reload. */
export const sharedWsEnabled = (): boolean => process.env.DOSHY_HA_SHARED_WS !== 'off';

type Entry = { WS: SocketFactory; session: HaWsSession };
type Registry = Map<string, Entry>;

// On globalThis, like the other server singletons: a Next dev hot reload must not orphan open sockets.
const holder = globalThis as typeof globalThis & { __doshyHaWs?: Registry };
const registry = (): Registry => (holder.__doshyHaWs ??= new Map());

/** The session for this home (one per address, token and socket class, kept in least-recently-used order, at most one per home plus one spare). Two homes may share one address with different tokens: neither closes the other. A session whose token was replaced retires by its idle close or by the cap. */
export function sessionFor(base: string, token: string, WS: SocketFactory): HaWsSession {
  const entries = registry();
  const key = `${base}\n${token}`;
  const hit = entries.get(key);
  if (hit?.WS === WS) {
    entries.delete(key); // re-inserting moves it to the back of the eviction order
    entries.set(key, hit);
    return hit.session;
  }
  hit?.session.close(); // the same key under another socket class: the old one is not reachable by anybody any more
  const session = new HaWsSession({ base, token, WS });
  entries.delete(key);
  entries.set(key, { WS, session });
  while (entries.size > MAX_HOMES + 1) {
    const [oldest, e] = entries.entries().next().value as [string, Entry];
    e.session.close();
    entries.delete(oldest);
  }
  return session;
}

/** Closes and forgets every session (tests). */
export function closeAllSessions(): void {
  const entries = registry();
  for (const e of entries.values()) e.session.close();
  entries.clear();
}
