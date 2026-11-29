// Home Assistant WebSocket helper: one command over its WebSocket API (after the token handshake). Used by the map, weather, calendar, assist and energy gateways and routes.
/** Just enough of the WebSocket API for the command below (the real global satisfies it; tests pass a fake). */
export type Socket = {
  send(data: string): void;
  close(): void;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onclose: ((e: unknown) => void) | null;
};
export type SocketFactory = new (url: string) => Socket;

export const socketUrl = (base: string) =>
  `${base.replace(/\/+$/, '').replace(/^http/, 'ws')}/api/websocket`;

/** Sends one command over HA's WebSocket API (after the token handshake) and resolves with its `result`. Rejects on auth failure, a failed command (`failure`, with HA's error code as `haCode`), error, close or timeout. */
export function wsCommand(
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
