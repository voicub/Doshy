import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_SCOPE, routeRequest, useRouteDatabase } from '@test/app/api/route.harness';
import { FakeSocket } from '@test/features/time-machine/data/ha-socket.harness';
import { rawNotification } from '@test/features/alerts/domain/notification.fixture';

const LIST = [rawNotification('a', '2026-02-01T00:00:00Z')];
const GET_TYPE = 'persistent_notification/get';

/** A fresh route (and container, so a fresh cache and log state) per test, on a fake Home Assistant websocket. */
async function route() {
  vi.resetModules();
  vi.stubGlobal('WebSocket', FakeSocket);
  return import('@/app/api/ha/notifications/route');
}
const ask = (mod: { GET(req: Request): Promise<Response> }, path = '/api/ha/notifications') =>
  mod.GET(routeRequest(path, { headers: TEST_SCOPE }));
/** Lets a call that runs in the background finish (only Date is faked in these tests). */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
const logged = () => vi.mocked(console.error).mock.calls;

describe('GET /api/ha/notifications', () => {
  useRouteDatabase();
  beforeEach(() => {
    vi.stubEnv('HA_URL', 'http://ha.local:8123');
    vi.stubEnv('HA_TOKEN', 'secret-token');
    vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // one socket per command: the fake answers each one by itself
    vi.useFakeTimers({ toFake: ['Date'] });
    FakeSocket.reset();
    FakeSocket.reply = (m) => (m.type === GET_TYPE ? LIST : { error: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is a node route that is never cached', async () => {
    const mod = await route();
    expect([mod.runtime, mod.dynamic]).toEqual(['nodejs', 'force-dynamic']);
  });

  it('answers the notifications without any stale marker', async () => {
    const res = await ask(await route());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ notifications: [expect.objectContaining({ id: 'a' })] });
    expect(logged()).toEqual([]);
  });

  it('serves 5 browsers asking together from one WebSocket round trip', async () => {
    const mod = await route();
    await Promise.all([1, 2, 3, 4, 5].map(() => ask(mod)));
    expect(FakeSocket.commands()).toHaveLength(1);
  });

  it('asks again with ?fresh=1 despite the ten second copy', async () => {
    const mod = await route();
    await ask(mod);
    await ask(mod, '/api/ha/notifications?fresh=1');
    expect(FakeSocket.commands()).toHaveLength(2);
  });

  it('answers an empty list with error:true and ONE log line when 5 requests share a failing call and no list was ever read', async () => {
    FakeSocket.reply = () => ({ error: true });
    const mod = await route();
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => ask(mod)));
    for (const r of replies) expect(await r.json()).toEqual({ notifications: [], error: true });
    expect(logged()).toEqual([['notifications: Home Assistant could not list notifications']]);
    expect(FakeSocket.commands()).toHaveLength(1);
  });

  it('serves the last good list as stale when Home Assistant fails later, one log line for a burst, and one when it answers again', async () => {
    const mod = await route();
    const first = await ask(mod);
    const { notifications } = await first.json();
    const readAt = Date.now();
    vi.setSystemTime(readAt + 20_000);
    FakeSocket.reply = () => ({ error: true });
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => ask(mod)));
    for (const r of replies) {
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ notifications, stale: true, staleAt: readAt });
    }
    expect(logged()).toHaveLength(1);
    FakeSocket.reply = (m) => (m.type === GET_TYPE ? LIST : { error: true });
    vi.setSystemTime(readAt + 40_000);
    const probing = await (await ask(mod)).json(); // nobody waits for Home Assistant after a failure: the last list, the probe runs in the background
    expect(probing.stale).toBe(true);
    await settle();
    const back = await (await ask(mod)).json();
    expect(back.stale).toBeUndefined();
    expect(logged().map((c) => c[0])).toEqual([
      'notifications: Home Assistant could not list notifications',
      'notifications: Home Assistant answers again',
    ]);
  });

  it('gives up on a list older than 30 minutes', async () => {
    const mod = await route();
    await ask(mod);
    vi.setSystemTime(Date.now() + 31 * 60_000);
    FakeSocket.reply = () => ({ error: true });
    expect(await (await ask(mod)).json()).toEqual({ notifications: [], error: true });
  });

  it('stops asking Home Assistant after three failures in a row and serves the stale list at once', async () => {
    const mod = await route();
    await ask(mod);
    vi.setSystemTime(Date.now() + 20_000);
    FakeSocket.reply = () => ({ error: true });
    for (let i = 0; i < 3; i++) {
      await ask(mod, '/api/ha/notifications?fresh=1');
      await settle();
    }
    const before = FakeSocket.commands().length;
    const res = await ask(mod, '/api/ha/notifications?fresh=1');
    expect((await res.json()).stale).toBe(true);
    expect(FakeSocket.commands()).toHaveLength(before);
  });

  it('answers an unknown home with its own 404 and does not log it', async () => {
    const res = await (
      await route()
    ).GET(
      routeRequest('/api/ha/notifications', {
        headers: { ...TEST_SCOPE, 'x-doshy-home': 'abc123def4' },
      }),
    );
    expect(res.status).toBe(404);
    expect(logged()).toEqual([]);
  });

  it('logs a Home Assistant that is not set up once for a burst', async () => {
    vi.stubEnv('HA_URL', '');
    vi.stubEnv('HA_TOKEN', '');
    const mod = await route();
    const replies = await Promise.all([1, 2, 3].map(() => ask(mod)));
    for (const r of replies) expect(await r.json()).toEqual({ notifications: [], error: true });
    expect(logged()).toHaveLength(1);
  });
});
