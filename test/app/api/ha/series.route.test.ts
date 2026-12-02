import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeRequest } from '@test/app/api/route.harness';

const HOUR = 3_600_000;
const iso = (t: number) => new Date(t).toISOString();

/** A fresh route (and container, so a fresh gateway cache) per test, on a stubbed Home Assistant. */
async function route() {
  vi.resetModules();
  return import('@/app/api/ha/series/route');
}

beforeEach(() => {
  vi.stubEnv('HA_URL', 'http://ha.local:8123');
  vi.stubEnv('HA_TOKEN', 'secret-token');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/ha/series', () => {
  it('is a node route that is never cached', async () => {
    const mod = await route();
    expect([mod.runtime, mod.dynamic]).toEqual(['nodejs', 'force-dynamic']);
  });

  it('answers the shaped bundle from Home Assistant history', async () => {
    const to = Date.now();
    const from = to - 4 * HOUR;
    const fetched: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      return Response.json([[{ entity_id: 'sensor.t', state: '21', last_updated: iso(from) }]]);
    });
    const res = await (
      await route()
    ).GET(routeRequest(`/api/ha/series?entities=sensor.t&from=${from}&to=${to}&points=20`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      from,
      to,
      series: { 'sensor.t': { kind: 'numeric', source: 'history', stepMs: (4 * HOUR) / 20 } },
    });
    expect(body.series['sensor.t'].v).toEqual(Array(20).fill(21));
    expect(fetched).toHaveLength(1);
    expect(fetched[0]).toContain('http://ha.local:8123/api/history/period/');
  });

  it.each([
    ['', 'entities is required'],
    ['?entities=sensor.t', 'from and to must be whole milliseconds'],
    ['?entities=sensor.t&from=9&to=3', 'to must be after from'],
    ['?entities=sensor.t&from=1&to=2&points=9', 'points must be a whole number from 20 to 720'],
  ])('answers 400 with a plain sentence for %s', async (query, error) => {
    const res = await (await route()).GET(routeRequest(`/api/ha/series${query}`));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
  });

  it('answers 502 with the reason when Home Assistant fails', async () => {
    const to = Date.now();
    vi.stubGlobal('fetch', async () => new Response('x', { status: 500 }));
    const res = await (
      await route()
    ).GET(routeRequest(`/api/ha/series?entities=sensor.t&from=${to - HOUR}&to=${to}`));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Home Assistant HTTP 500' });
  });

  it('answers 502 when the Home Assistant address is not set', async () => {
    vi.stubEnv('HA_URL', '');
    const to = Date.now();
    const res = await (
      await route()
    ).GET(routeRequest(`/api/ha/series?entities=sensor.t&from=${to - HOUR}&to=${to}`));
    expect(res.status).toBe(502);
  });
});
