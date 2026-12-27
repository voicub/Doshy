// Fault injection and push support for scripts/perf/fake-ha.mjs: held WebSocket commands, state_changed and subscribe_entities pushes, connection counters, a restart simulation.
import { setTimeout as sleep } from 'node:timers/promises';

const MAX_TIMER = 2 ** 31 - 1;
const RESTART_GRACE_MS = 25;

/** Holds a WebSocket command for `ms` (a huge value never answers). The timer does not keep the process alive. */
export const stall = (ms) =>
  ms > 0 ? sleep(Math.min(ms, MAX_TIMER), undefined, { ref: false }) : undefined;

const epochSeconds = (iso) => Date.parse(iso) / 1000;
/** HA's compressed entity shape of subscribe_entities. */
const compressed = (st) => ({
  s: st.state,
  a: st.attributes,
  c: st.context?.id ?? null,
  lc: epochSeconds(st.last_changed),
  lu: epochSeconds(st.last_updated),
});

/** WebSocket bookkeeping: connection counters, subscriptions and the events pushed to them. */
export function createWsHub() {
  const conns = new Set();
  let counts;
  const reset = () => {
    counts = { opened: 0, closed: 0, authenticated: 0, eventsPushed: 0 };
  };
  reset();

  const subscribers = () => {
    let n = 0;
    for (const c of conns) n += c.subs.size;
    return n;
  };
  const push = (conn, id, event) => {
    counts.eventsPushed++;
    conn.ws.send(JSON.stringify({ id, type: 'event', event }));
  };

  return {
    reset,
    /** A socket was upgraded; call `closed` when it goes away. */
    opened(ws) {
      const conn = { ws, authed: false, subs: new Map() };
      conns.add(conn);
      counts.opened++;
      return conn;
    },
    authenticated(conn) {
      conn.authed = true;
      counts.authenticated++;
    },
    closed(conn) {
      if (conns.delete(conn)) counts.closed++;
    },
    get watching() {
      return subscribers() > 0;
    },
    /**
     * Subscription commands: `{ result, after }` (send the result, then call `after`), or undefined for any other command.
     * `states()` lists the current entities for the first subscribe_entities message.
     */
    command(conn, msg, states) {
      if (msg.type === 'unsubscribe_events') {
        conn.subs.delete(msg.subscription);
        return { result: null };
      }
      if (msg.type === 'subscribe_events') {
        if (msg.event_type === undefined || msg.event_type === 'state_changed')
          conn.subs.set(msg.id, 'events');
        return { result: null };
      }
      if (msg.type === 'subscribe_entities') {
        conn.subs.set(msg.id, 'entities');
        return {
          result: null,
          after: () =>
            push(conn, msg.id, {
              a: Object.fromEntries(states().map((st) => [st.entity_id, compressed(st)])),
            }),
        };
      }
      return undefined;
    },
    /** One state change: `before` is a copy of the entity from before the change (null when new). */
    publish(before, after) {
      const time_fired = new Date().toISOString();
      for (const conn of conns) {
        for (const [id, kind] of conn.subs) {
          push(
            conn,
            id,
            kind === 'events'
              ? {
                  event_type: 'state_changed',
                  data: { entity_id: after.entity_id, old_state: before, new_state: after },
                  origin: 'LOCAL',
                  time_fired,
                  context: after.context ?? null,
                }
              : { c: { [after.entity_id]: { '+': compressed(after) } } },
          );
        }
      }
    },
    snapshot() {
      let authenticatedOpen = 0;
      for (const c of conns) if (c.authed) authenticatedOpen++;
      return { ...counts, open: conns.size, authenticatedOpen, subscribers: subscribers() };
    },
  };
}

/** POST /__restart: every socket dies, new connections are refused (the port is closed) for `downMs`, then the server listens again. */
export function createRestarter(server, sockets, host) {
  let timer;
  let restarts = 0;
  let down = false;
  let stopped = false;
  return {
    get restarts() {
      return restarts;
    },
    get down() {
      return down;
    },
    /** Returns false while a restart is already running. */
    restart(port, downMs) {
      if (down || stopped) return false;
      down = true;
      restarts++;
      // A short grace so the control reply that asked for the restart gets out first.
      timer = setTimeout(() => {
        for (const s of sockets) s.destroy();
        server.close();
        timer = setTimeout(() => {
          if (stopped) return;
          server.listen(port, host, () => {
            down = false;
          });
        }, downMs);
      }, RESTART_GRACE_MS);
      return true;
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
