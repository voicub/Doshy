import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_SCOPE, routeRequest, useRouteDatabase } from '@test/app/api/route.harness';

const STALE_AT = 'x-doshy-ha-stale-at';
const LIST = [
  { entity_id: 'light.a', state: 'on', attributes: { friendly_name: 'A', junk: 1 } },
  { entity_id: 'sensor.t', state: '21', attributes: {} },
];

/** A fresh route (and container, so a fresh cache and log state) per test. */
async function route() {
  vi.resetModules();
  delete (globalThis as { __doshyStatesGuarded?: unknown }).__doshyStatesGuarded;
  return import('@/app/api/ha/states/route');
}
const ask = (mod: { GET(req: Request): Promise<Response> }, headers: Record<string, string> = {}) =>
  mod.GET(routeRequest('/api/ha/states', { headers: { ...TEST_SCOPE, ...headers } }));
/** Lets a call that runs in the background finish (only Date is faked in these tests). */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
const logged = () => vi.mocked(console.error).mock.calls;
let fetched: string[];
let answer: () => Response;

describe('GET /api/ha/states', () => {
  useRouteDatabase();
  beforeEach(() => {
    vi.stubEnv('HA_URL', 'http://ha.local:8123');
    vi.stubEnv('HA_TOKEN', 'secret-token');
    vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // the live copy is not part of these tests: REST only
    vi.useFakeTimers({ toFake: ['Date'] });
    fetched = [];
    answer = () => Response.json(LIST);
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      return answer();
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    delete (globalThis as { __doshyStatesGuarded?: unknown }).__doshyStatesGuarded;
  });

  it('is a node route that is never cached', async () => {
    const mod = await route();
    expect([mod.runtime, mod.dynamic]).toEqual(['nodejs', 'force-dynamic']);
  });

  it('answers the cut down list with an ETag, no stale header, and 5 browsers share one fetch', async () => {
    const mod = await route();
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => ask(mod)));
    expect(fetched).toEqual(['http://ha.local:8123/api/states']);
    for (const r of replies) {
      expect(r.status).toBe(200);
      expect(r.headers.get('cache-control')).toBe('no-store');
      expect(r.headers.get('etag')).toMatch(/^"/);
      expect(r.headers.get(STALE_AT)).toBeNull();
    }
    expect(JSON.parse(JSON.stringify(await replies[0].json()))).toEqual([
      { entity_id: 'light.a', state: 'on', attributes: { friendly_name: 'A' } },
      { entity_id: 'sensor.t', state: '21', attributes: {} },
    ]);
    expect(logged()).toEqual([]);
  });

  it('answers 304 for the ETag it gave', async () => {
    const mod = await route();
    const etag = (await ask(mod)).headers.get('etag') ?? '';
    const res = await ask(mod, { 'if-none-match': etag });
    expect(res.status).toBe(304);
    expect(res.headers.get('etag')).toBe(etag);
    expect(res.headers.get(STALE_AT)).toBeNull();
  });

  it('answers 502 with a plain sentence and ONE log line when 5 requests share a failing call and nothing was ever read', async () => {
    answer = () => new Response('', { status: 503 });
    const mod = await route();
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => ask(mod)));
    for (const r of replies) {
      expect(r.status).toBe(502);
      expect((await r.json()).error).toBe('Home Assistant HTTP 503');
    }
    expect(fetched).toHaveLength(1);
    expect(logged()).toEqual([['states: Home Assistant HTTP 503']]);
  });

  it('serves the last list with x-doshy-ha-stale-at and its own ETag while Home Assistant fails, one log line for the burst', async () => {
    const mod = await route();
    const good = await ask(mod);
    const etag = good.headers.get('etag') ?? '';
    const body = await good.text();
    const readAt = Date.now();
    vi.setSystemTime(readAt + 5000);
    answer = () => new Response('', { status: 503 });
    const replies = await Promise.all([1, 2, 3, 4, 5].map(() => ask(mod)));
    for (const r of replies) {
      expect(r.status).toBe(200);
      expect(r.headers.get(STALE_AT)).toBe(String(readAt));
      expect(r.headers.get('etag')).toBe(etag);
      expect(await r.text()).toBe(body);
    }
    expect(logged()).toHaveLength(1);
  });

  it('sends the stale header on a 304 too', async () => {
    const mod = await route();
    const etag = (await ask(mod)).headers.get('etag') ?? '';
    const readAt = Date.now();
    vi.setSystemTime(readAt + 5000);
    answer = () => new Response('', { status: 503 });
    const res = await ask(mod, { 'if-none-match': etag });
    expect(res.status).toBe(304);
    expect(res.headers.get(STALE_AT)).toBe(String(readAt));
    expect(res.headers.get('etag')).toBe(etag);
  });

  it('answers a failure again once the last list is older than 5 minutes', async () => {
    const mod = await route();
    await ask(mod);
    vi.setSystemTime(Date.now() + 5 * 60_000 + 1000);
    answer = () => new Response('', { status: 503 });
    expect((await ask(mod)).status).toBe(502);
  });

  it('stops asking Home Assistant after three failures in a row, and is quiet about it', async () => {
    const mod = await route();
    await ask(mod);
    vi.setSystemTime(Date.now() + 5000);
    answer = () => new Response('', { status: 503 });
    for (let i = 0; i < 3; i++) {
      await ask(mod);
      await settle(); // after the first failure the probe runs in the background
      vi.setSystemTime(Date.now() + 1100);
    }
    const asked = fetched.length;
    const res = await ask(mod);
    expect(res.headers.get(STALE_AT)).not.toBeNull();
    expect(fetched).toHaveLength(asked);
    expect(logged()).toHaveLength(1);
  });

  it('answers an unknown home with its own 404 and does not log it', async () => {
    const res = await ask(await route(), { 'x-doshy-home': 'abc123def4' });
    expect(res.status).toBe(404);
    expect(logged()).toEqual([]);
    expect(fetched).toEqual([]);
  });
});
