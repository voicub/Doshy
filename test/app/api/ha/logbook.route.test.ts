import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeRequest } from '@test/app/api/route.harness';
import { FakeSocket } from '@test/features/time-machine/data/ha-socket.harness';

const DAY = 24 * 3_600_000;

/** A fresh route (and container, so a fresh gateway cache) per test, on a fake Home Assistant websocket. */
async function route() {
  vi.resetModules();
  vi.stubGlobal('WebSocket', FakeSocket);
  return import('@/app/api/ha/logbook/route');
}

beforeEach(() => {
  vi.stubEnv('HA_URL', 'http://ha.local:8123');
  vi.stubEnv('HA_TOKEN', 'secret-token');
  FakeSocket.reset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/ha/logbook', () => {
  it('is a node route that is never cached', async () => {
    const mod = await route();
    expect([mod.runtime, mod.dynamic]).toEqual(['nodejs', 'force-dynamic']);
  });

  it('answers the logbook lines of Home Assistant', async () => {
    const to = Date.now();
    FakeSocket.reply = () => [
      { when: to / 1000, entity_id: 'light.a', state: 'on', context_name: 'Ann' },
    ];
    const res = await (
      await route()
    ).GET(routeRequest(`/api/ha/logbook?entities=light.a&from=${to - DAY}&to=${to}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      from: to - DAY,
      to,
      truncated: false,
      entries: [{ t: to, entity: 'light.a', state: 'on', by: 'Ann' }],
    });
  });

  it.each([
    ['', 'entities is required'],
    ['?entities=light.a|brightness&from=1&to=2', 'invalid entity id'],
    ['?entities=light.a&from=1&to=2000000000000', 'the window may be at most 31 days'],
  ])('answers 400 with a plain sentence for %s', async (query, error) => {
    const res = await (await route()).GET(routeRequest(`/api/ha/logbook${query}`));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
  });

  it('answers 502 with a plain sentence when Home Assistant refuses the command', async () => {
    const to = Date.now();
    FakeSocket.reply = () => ({ error: true });
    const res = await (
      await route()
    ).GET(routeRequest(`/api/ha/logbook?entities=light.a&from=${to - DAY}&to=${to}`));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Home Assistant could not read its logbook' });
  });
});
