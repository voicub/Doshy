// Home Assistant WebSocket helper: one command over its WebSocket API. Used by the map, weather, calendar, assist, energy, alerts, time machine and twin gateways and routes.
// By default the command rides the shared, persistent session of that home (src/core/services/home-assistant/ha-ws-session.utils.ts); `DOSHY_HA_SHARED_WS=off` opens one WebSocket per command, as before.
import { sessionFor, sharedWsEnabled } from './ha-ws-pool.utils';
import { socketUrl, type SocketFactory } from './ha-ws-socket.utils';

export { socketUrl, type Socket, type SocketFactory } from './ha-ws-socket.utils';

/** Sends one command over HA's WebSocket API (after the token handshake) and resolves with its `result`. Rejects on auth failure, a failed command (`failure`, with HA's error code as `haCode`), error, close or timeout (12 s over the shared connection, 5 s one-shot, unless `timeoutMs` says otherwise). */
export function wsCommand(
  base: string,
  token: string,
  WS: SocketFactory,
  command: Record<string, unknown>,
  failure: string,
  timeoutMs?: number,
): Promise<unknown> {
  return sharedWsEnabled()
    ? sessionFor(base, token, WS).command(command, failure, timeoutMs)
    : wsCommandOnce(base, token, WS, command, failure, timeoutMs);
}

/** The one-shot way: a new WebSocket, the handshake, one command, close. */
export function wsCommandOnce(
  base: string,
  token: string,
  WS: SocketFactory,
  command: Record<string, unknown>,
  failure: string,
  timeoutMs = 5000,
): Promise<unknown> {
  const { promise, resolve, reject } = Promise.withResolvers<unknown>();
  const ws = new WS(socketUrl(base));
  const end = (fn: () => void) => {
    ws.onclose = ws.onerror = null;
    clearTimeout(timer);
    try {
      ws.close();
    } catch {
      /* already closed */
    }
    fn();
  };
  const timer = setTimeout(
    () => end(() => reject(new Error('Home Assistant did not answer in time'))),
    timeoutMs,
  );
  ws.onerror = () => end(() => reject(new Error('Could not reach Home Assistant')));
  ws.onclose = () => end(() => reject(new Error('Connection closed')));
  ws.onmessage = (e) => {
    let m: {
      type?: string;
      id?: number;
      success?: boolean;
      result?: unknown;
      error?: { code?: string };
    };
    try {
      m = JSON.parse(String(e.data));
    } catch {
      return;
    }
    if (m.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
    else if (m.type === 'auth_ok') ws.send(JSON.stringify({ id: 1, ...command }));
    else if (m.type === 'auth_invalid')
      end(() => reject(new Error('Home Assistant refused the token')));
    else if (m.id === 1 && m.type === 'result')
      end(() =>
        m.success
          ? resolve(m.result)
          : reject(Object.assign(new Error(failure), { haCode: m.error?.code })),
      );
  };
  return promise;
}
