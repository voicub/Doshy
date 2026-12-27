import { vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { makeHaState } from '@test/features/map/domain/map-zones.fixture';
import { MapGateway } from '@/features/map/data/map.gateway';
import type { HaState } from '@/features/map/domain/map-zones.utils';
import type { Socket } from '@/core/services/home-assistant/ha-ws-command.utils';

export { MAIN_HA_HOME as HOME };

export type Reply = { success: boolean; result?: unknown; error?: { code: string } } | 'close';

/** What Home Assistant knows by default: the Home zone, a phone and one person. */
export const STATES: HaState[] = [
  makeHaState('zone.home', { latitude: 1, longitude: 2, radius: 100 }),
  makeHaState('device_tracker.phone', { friendly_name: 'Phone' }),
  makeHaState('person.ann', { friendly_name: 'Ann', id: 'ann' }),
];

export type FakeHa = {
  sent: Record<string, unknown>[];
  ha: FakeHomeAssistantService;
  gateway: MapGateway;
};
/**
 * A Home Assistant that is only a function: every command that reaches the (fake) WebSocket is recorded in `sent` and answered by `handler`;
 * the REST `states` come from `states`. The real MapGateway runs on top of it, so nothing here can reach a real Home Assistant.
 */
export function fakeHa(
  handler: (command: Record<string, unknown>) => Reply,
  opts: { authInvalid?: boolean; states?: HaState[]; statesStatus?: number } = {},
): FakeHa {
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // one socket per command: the fake answers every command with the id it was sent
  const sent: Record<string, unknown>[] = [];
  class FakeSocket implements Socket {
    onmessage: Socket['onmessage'] = null;
    onerror: Socket['onerror'] = null;
    onclose: Socket['onclose'] = null;
    constructor(_url: string) {
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: 'auth_required' }) }));
    }
    send(data: string) {
      const m = JSON.parse(data);
      if (m.type === 'auth')
        return void queueMicrotask(() =>
          this.onmessage?.({ data: JSON.stringify({ type: opts.authInvalid ? 'auth_invalid' : 'auth_ok' }) }),
        );
      sent.push(m);
      const r = handler(m);
      queueMicrotask(() =>
        r === 'close'
          ? this.onclose?.({})
          : this.onmessage?.({ data: JSON.stringify({ id: m.id, type: 'result', ...r }) }),
      );
    }
    close() {}
  }
  const ha = new FakeHomeAssistantService();
  ha.fetch = async () =>
    opts.statesStatus ? new Response('nope', { status: opts.statesStatus }) : Response.json(opts.states ?? STATES);
  return { sent, ha, gateway: new MapGateway(ha, FakeSocket) };
}
