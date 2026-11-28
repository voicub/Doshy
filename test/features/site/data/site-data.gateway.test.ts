import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { SiteDataGateway } from '@/features/site/data/site-data.gateway';
import { latLonToSite } from '@/features/site/domain/geo.utils';
import { OVERPASS_URLS } from '@/features/site/domain/site-data.constants';
import { TERRAIN_FAILED_NOTE } from '@/features/site/domain/site-elevation.utils';
import { SiteError } from '@/features/site/domain/site.errors';
import { USER_AGENT } from '@/features/site/domain/site.constants';

const C = { lat: 51.4779, lon: -0.0015 };
const fixture: unknown = JSON.parse(readFileSync(new URL('../domain/site-osm.fixture.json', import.meta.url), 'utf8'));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Call = { url: string; init?: RequestInit };
/** A fake network: Overpass answers `overpass` (or fails), Open-Meteo a rising plane (or fails). */
function network(opts: { overpass?: (n: number) => Response; elevation?: 'ok' | 'fail' } = {}) {
  const calls: Call[] = [];
  let overpassCalls = 0;
  const fetchFn = async (url: string, init?: RequestInit): Promise<Response> => {
    calls.push({ url, init });
    if (url.includes('open-meteo')) {
      if (opts.elevation === 'fail') return json({ error: true }, 429);
      const sp = new URL(url).searchParams;
      const lats = (sp.get('latitude') ?? '').split(',').map(Number);
      const lons = (sp.get('longitude') ?? '').split(',').map(Number);
      return json({ elevation: lats.map((la, i) => 200 + 0.1 * latLonToSite(C, la, lons[i])[0]) });
    }
    return (opts.overpass ?? (() => json(fixture)))(overpassCalls++);
  };
  vi.stubGlobal('fetch', fetchFn);
  return { calls, overpass: () => calls.filter((c) => !c.url.includes('open-meteo')), elevation: () => calls.filter((c) => c.url.includes('open-meteo')) };
}

function setup() {
  const logger = new FakeLoggerService();
  const gateway = new SiteDataGateway(logger);
  gateway.retryDelayMs = 0;
  gateway.batchDelayMs = 0;
  return { logger, gateway };
}

describe('SiteDataGateway', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Overpass: sends our User-Agent and only the query, falls back to the mirror, then retries the main server once', async () => {
    const { gateway } = setup();
    const net = network({ overpass: (n) => (n < 2 ? json({}, 504) : json(fixture)) });
    const { data } = await gateway.build(C.lat, C.lon, 150, 1);
    expect(data.buildings.length).toBe(15);
    expect(net.overpass().map((c) => c.url)).toEqual([OVERPASS_URLS[0], OVERPASS_URLS[1], OVERPASS_URLS[0]]);
    const init = net.overpass()[0].init;
    expect((init?.headers as Record<string, string>)['user-agent']).toBe(USER_AGENT);
    expect(String(init?.body)).toMatch(/^data=/);
    expect(init?.redirect).toBe('error');
  });

  it('Overpass: a half-finished answer (remark) counts as a failure and gives no buildings after three tries', async () => {
    const { gateway, logger } = setup();
    const net = network({ overpass: () => json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1' }) });
    const { data, complete } = await gateway.build(C.lat, C.lon, 150, 1);
    expect(net.overpass()).toHaveLength(3);
    expect(data.buildings).toEqual([]);
    expect(complete).toBe(false);
    expect(logger.of('error').map((e) => e.message)).toEqual(OVERPASS_URLS.concat(OVERPASS_URLS[0]).map((u) => `site data: overpass ${new URL(u).host}:`));
  });

  it('a full answer: OpenStreetMap parts, a terrain grid, both credits, complete', async () => {
    const { gateway } = setup();
    network();
    const { data, complete } = await gateway.build(C.lat, C.lon, 150, 42);
    expect(complete).toBe(true);
    expect(data.fetchedAt).toBe(42);
    expect(data.buildings.length).toBe(15);
    expect(data.roads.length).toBe(6);
    expect(data.terrain && data.terrain.h.length === data.terrain.n ** 2).toBe(true);
    expect(data.attribution.some((s) => s.includes('OpenStreetMap')) && data.attribution.some((s) => s.includes('Copernicus'))).toBe(true);
  });

  it('elevation requests are batched at 100 points and carry only coordinates', async () => {
    const { gateway } = setup();
    const net = network();
    await gateway.build(C.lat, C.lon, 600, 1);
    expect(net.elevation()).toHaveLength(5); // 21 x 21 = 441 points
    for (const c of net.elevation()) {
      expect(c.url).toMatch(/^https:\/\/api\.open-meteo\.com\/v1\/elevation\?latitude=[-\d.,]+&longitude=[-\d.,]+$/);
      expect(new URL(c.url).searchParams.get('latitude')?.split(',').length).toBeLessThanOrEqual(100);
    }
  });

  it('elevation down: each batch is tried twice, buildings still come, with a plain note, no terrain, never upstream text', async () => {
    const { gateway } = setup();
    const net = network({ elevation: 'fail' });
    const { data, complete } = await gateway.build(C.lat, C.lon, 150, 5);
    expect(net.elevation()).toHaveLength(2);
    expect(data.terrain).toBeUndefined();
    expect(data.buildings.length).toBe(15);
    expect(complete).toBe(false);
    expect(data.notes).toContain(TERRAIN_FAILED_NOTE);
    expect(JSON.stringify(data)).not.toMatch(/429|HTTP/);
  });

  it('a malformed elevation answer gives no terrain', async () => {
    const { gateway } = setup();
    network();
    vi.stubGlobal('fetch', async (url: string) => (url.includes('open-meteo') ? json({ elevation: [1, 2, 3] }) : json(fixture)));
    const { data } = await gateway.build(C.lat, C.lon, 150, 5);
    expect(data.terrain).toBeUndefined();
    expect(data.notes).toContain(TERRAIN_FAILED_NOTE);
  });

  it('OpenStreetMap down: the ground height still comes, with a note; both down: a 502 sentence', async () => {
    const { gateway } = setup();
    network({ overpass: () => json({}, 504) });
    const { data } = await gateway.build(C.lat, C.lon, 150, 5);
    expect(data.buildings).toEqual([]);
    expect(data.terrain).toBeDefined();
    expect(data.attribution.some((s) => s.includes('OpenStreetMap'))).toBe(false);
    network({ overpass: () => json({}, 504), elevation: 'fail' });
    await expect(gateway.build(C.lat, C.lon, 150, 5)).rejects.toSatisfy((e: unknown) => e instanceof SiteError && e.status === 502 && !/504|429/.test(e.message));
  });
});
