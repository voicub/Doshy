// The small WebSocket surface the Home Assistant helpers use (src/core/services/home-assistant/ha-ws-command.utils.ts re-exports it, the callers import it from there).
/** Just enough of the WebSocket API for the helpers (the real global satisfies it; tests pass a fake). */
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
