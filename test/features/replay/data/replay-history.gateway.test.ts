import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeSeriesGateway } from '@test/features/time-machine/domain/series.gateway.fake';
import { ReplayHistoryGateway } from '@/features/replay/data/replay-history.gateway';
import { historyPaths, shapeReplay } from '@/features/replay/domain/replay-history.utils';

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0);
const HOUR = 3_600_000;
const ENTITIES = ['light.lamp', 'cover.blind', 'sensor.temp'];

const rows = (id: string, state: string, at: number) => [
  { entity_id: id, state, last_updated: new Date(at).toISOString(), attributes: {} },
];
/** What Home Assistant answers to each query: one list of rows per entity asked. */
const answerFor = (path: string): unknown =>
  decodeURIComponent(/filter_entity_id=([^&]+)/.exec(path)?.[1] ?? '')
    .split(',')
    .map((id) => rows(id, 'on', NOW - HOUR));

let ha: FakeHomeAssistantService;
let gateway: ReplayHistoryGateway;
let paths: string[];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  ha = new FakeHomeAssistantService();
  paths = [];
  ha.fetch = async (path) => {
    paths.push(path);
    return Response.json(answerFor(path));
  };
  gateway = new ReplayHistoryGateway(ha);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('ReplayHistoryGateway.load', () => {
  it('asks one query with attributes and one minimal query for the rest', async () => {
    await gateway.load(ha.home, ENTITIES, 24);
    expect(paths).toEqual(historyPaths(ENTITIES, NOW - 24 * HOUR, NOW));
    expect(paths).toHaveLength(2);
    expect(paths[0]).toContain('filter_entity_id=light.lamp,cover.blind&');
    expect(paths[0]).not.toContain('minimal_response');
    expect(paths[1]).toContain('filter_entity_id=sensor.temp&minimal_response&no_attributes');
  });

  it('asks only the query that has entities', async () => {
    await gateway.load(ha.home, ['light.lamp', 'fan.f', 'climate.c', 'media_player.m'], 24);
    expect(paths).toHaveLength(1);
    await gateway.load(ha.home, ['sensor.a', 'switch.b'], 24);
    expect(paths).toHaveLength(2);
    expect(paths[1]).toContain('minimal_response');
  });

  it('shapes the answers into the compact wire format', async () => {
    const wire = await gateway.load(ha.home, ENTITIES, 24);
    const from = NOW - 24 * HOUR;
    expect(wire).toEqual(shapeReplay(ENTITIES.map((id) => [rows(id, 'on', NOW - HOUR)]), ENTITIES, from, NOW, 24));
    expect(wire).toMatchObject({ from, to: NOW, bucketMs: 60_000 });
    expect(Object.keys(wire.entities).sort()).toEqual([...ENTITIES].sort());
  });

  it('asks Home Assistant of the given home', async () => {
    const cabin = { ...ha.home, id: 'cabin' };
    await gateway.load(cabin, ['sensor.a'], 24);
    expect(ha.callsTo('fetchOf')[0].args[0]).toBe(cabin);
  });

  it('answers a second call for the same home, entities and span from the cache', async () => {
    const first = await gateway.load(ha.home, ENTITIES, 24);
    const second = await gateway.load(ha.home, [...ENTITIES].reverse(), 24);
    expect(second).toBe(first);
    expect(paths).toHaveLength(2);
  });

  it('shares one fetch between callers that ask together', async () => {
    await Promise.all([
      gateway.load(ha.home, ENTITIES, 24),
      gateway.load(ha.home, ENTITIES, 24),
    ]);
    expect(paths).toHaveLength(2);
  });

  it('asks again for another home, another span or another entity list', async () => {
    await gateway.load(ha.home, ENTITIES, 24);
    await gateway.load({ ...ha.home, id: 'cabin' }, ENTITIES, 24);
    expect(paths).toHaveLength(4);
    await gateway.load(ha.home, ENTITIES, 168);
    expect(paths).toHaveLength(6);
    await gateway.load(ha.home, ['sensor.other'], 24);
    expect(paths).toHaveLength(7);
  });

  it('asks again after the cache expired (120 s)', async () => {
    await gateway.load(ha.home, ['sensor.a'], 24);
    vi.setSystemTime(NOW + 119_000);
    await gateway.load(ha.home, ['sensor.a'], 24);
    expect(paths).toHaveLength(1);
    vi.setSystemTime(NOW + 121_000);
    await gateway.load(ha.home, ['sensor.a'], 24);
    expect(paths).toHaveLength(2);
  });

  it('throws the Home Assistant status when it answers not ok, and does not cache it', async () => {
    ha.fetch = async () => new Response('nope', { status: 503 });
    await expect(gateway.load(ha.home, ['sensor.a'], 24)).rejects.toThrow(
      'Home Assistant HTTP 503',
    );
    ha.fetch = async (path) => Response.json(answerFor(path));
    await expect(gateway.load(ha.home, ['sensor.a'], 24)).resolves.toMatchObject({ to: NOW });
  });

  describe('the 30 day span', () => {
    const THIRTY = 720;
    const stats = (entities: string[], from: number, to: number) => ({
      from,
      to,
      series: Object.fromEntries(
        entities.map((id) => [
          id,
          {
            kind: 'numeric' as const,
            source: 'statistics' as const,
            stepMs: HOUR,
            t: [from + HOUR],
            v: [3.5],
            lo: [3.5],
            hi: [3.5],
            gaps: [],
          },
        ]),
      ),
    });

    beforeEach(() => {
      ha.fetch = async (path) =>
        Response.json(
          decodeURIComponent(/filter_entity_id=([^&]+)/.exec(path)?.[1] ?? '')
            .split(',')
            .map((id) => rows(id, id.startsWith('sensor.') ? '21.5' : 'on', NOW - HOUR)),
        );
    });

    it('fills in the numbers older than the recorder from the long-term statistics', async () => {
      const series = new FakeSeriesGateway(stats);
      gateway = new ReplayHistoryGateway(ha, series);
      const wire = await gateway.load(ha.home, ['sensor.temp', 'light.lamp'], THIRTY);
      expect(series.callsTo('load')).toHaveLength(1);
      expect(series.callsTo('load')[0].args.slice(1, 2)).toEqual([['sensor.temp']]);
      expect(wire.entities['sensor.temp'][0]).toEqual([NOW - THIRTY * HOUR + HOUR, '3.5']);
      expect(wire.entities['light.lamp'][0][1]).toBe('on');
    });

    it('does not ask for statistics on the 24 hour and 7 day spans', async () => {
      const series = new FakeSeriesGateway(stats);
      gateway = new ReplayHistoryGateway(ha, series);
      await gateway.load(ha.home, ['sensor.temp'], 24);
      await gateway.load(ha.home, ['sensor.temp'], 168);
      expect(series.callsTo('load')).toHaveLength(0);
    });

    it('keeps the recorder answer when the statistics cannot be read', async () => {
      const series = new FakeSeriesGateway(stats);
      series.failNext('load');
      gateway = new ReplayHistoryGateway(ha, series);
      const wire = await gateway.load(ha.home, ['sensor.temp'], THIRTY);
      expect(wire.entities['sensor.temp']).toHaveLength(1);
    });
  });
});
