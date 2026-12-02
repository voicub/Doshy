import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeSocket } from './ha-socket.harness';

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0);
const DAY = 24 * 3_600_000;
const FROM = NOW - DAY;
const ITEMS = [
  { when: (NOW - 1000) / 1000, entity_id: 'light.a', state: 'off', context_entity_id_name: 'Night schedule' },
  { when: NOW - 3_000_000, entity_id: 'light.a', state: 'on', context_name: 'Ann' },
  { when: new Date(NOW - 2_000_000).toISOString(), entity_id: 'lock.door', state: 'locked' },
  { when: NOW / 1000, name: 'Night schedule', message: 'triggered', domain: 'automation' },
];
const ha = new FakeHomeAssistantService();

async function make() {
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.resetModules();
  const { EventsGateway } = await import('@/features/time-machine/data/events.gateway');
  return new EventsGateway();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  FakeSocket.reset();
  FakeSocket.reply = () => ITEMS;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('EventsGateway.load', () => {
  it('asks logbook/get_events with ISO times and the entity ids, and shapes the lines oldest first', async () => {
    const gateway = await make();
    const wire = await gateway.load(ha.home, ['light.a', 'lock.door'], FROM, NOW);
    expect(FakeSocket.opened).toHaveLength(1);
    expect(FakeSocket.opened[0].url).toBe('ws://ha.local:8123/api/websocket');
    expect(FakeSocket.opened[0].sent[0]).toEqual({ type: 'auth', access_token: 'secret-token' });
    expect(FakeSocket.commands()).toEqual([
      {
        id: 1,
        type: 'logbook/get_events',
        start_time: new Date(FROM).toISOString(),
        end_time: new Date(NOW).toISOString(),
        entity_ids: ['light.a', 'lock.door'],
      },
    ]);
    expect(wire).toEqual({
      from: FROM,
      to: NOW,
      truncated: false,
      entries: [
        { t: NOW - 3_000_000, entity: 'light.a', state: 'on', by: 'Ann' },
        { t: NOW - 2_000_000, entity: 'lock.door', state: 'locked' },
        { t: NOW - 1000, entity: 'light.a', state: 'off', by: 'Night schedule' },
      ],
    });
  });

  it('keeps the answer 30 s per home, entities and window (to the minute), so browsers asking together open one socket', async () => {
    const gateway = await make();
    const [a, b] = await Promise.all([
      gateway.load(ha.home, ['light.a', 'lock.door'], FROM, NOW),
      gateway.load(ha.home, ['lock.door', 'light.a'], FROM + 5000, NOW + 5000),
    ]);
    expect(a).toBe(b);
    vi.setSystemTime(NOW + 29_000);
    await gateway.load(ha.home, ['light.a', 'lock.door'], FROM, NOW);
    expect(FakeSocket.opened).toHaveLength(1);
    vi.setSystemTime(NOW + 31_000);
    await gateway.load(ha.home, ['light.a', 'lock.door'], FROM, NOW);
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it('asks again for another home or entity list', async () => {
    const gateway = await make();
    await gateway.load(ha.home, ['light.a'], FROM, NOW);
    await gateway.load({ ...ha.home, id: 'main' }, ['light.b'], FROM, NOW);
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it('rejects with a plain sentence when Home Assistant refuses, and does not keep the failure', async () => {
    const gateway = await make();
    FakeSocket.reply = () => ({ error: true });
    await expect(gateway.load(ha.home, ['light.a'], FROM, NOW)).rejects.toThrow('Home Assistant could not read its logbook');
    FakeSocket.reply = () => ITEMS;
    await expect(gateway.load(ha.home, ['light.a'], FROM, NOW)).resolves.toMatchObject({ truncated: false });
  });
});
