import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeHomeAssistantService,
  MAIN_HA_HOME,
} from '@test/core/services/home-assistant/home-assistant.service.fake';
import { AnomalyHistoryGateway } from '@/features/anomaly/data/anomaly-history.gateway';
import { CHUNK } from '@/features/anomaly/domain/anomaly-history.utils';
import { HOUR_MS } from '@/features/anomaly/domain/anomaly-wire.utils';

const NOW = 30 * 24 * HOUR_MS;
const hourAgo = (hours: number) => new Date(NOW - hours * HOUR_MS).toISOString();

/** A body of `megabytes` MB that never ends on its own: the reader must stop it at its cap. */
function bigBody(megabytes: number): Response {
  const chunk = new Uint8Array(1024 * 1024).fill(32);
  let sent = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < megabytes) controller.enqueue(chunk);
        else controller.close();
      },
    }),
  );
}

describe('AnomalyHistoryGateway.read', () => {
  let ha: FakeHomeAssistantService;
  let gateway: AnomalyHistoryGateway;
  let paths: string[];
  let methods: (string | undefined)[];

  const entities = (n: number) => Array.from({ length: n }, (_, i) => `sensor.t${i}`);
  const history = (entity: string, state: string) => [
    [{ entity_id: entity, state, last_changed: hourAgo(21 * 24) }],
  ];

  beforeEach(() => {
    ha = new FakeHomeAssistantService();
    gateway = new AnomalyHistoryGateway(ha);
    paths = [];
    methods = [];
    ha.fetch = async (path, init) => {
      paths.push(path);
      methods.push(init?.method);
      if (path === 'config') return Response.json({ time_zone: 'Europe/Bucharest' });
      if (path === 'states') return Response.json([]);
      return Response.json(history('sensor.t0', '20'));
    };
  });

  it('asks for the history in chunks of CHUNK sensors, read only', async () => {
    await gateway.read(MAIN_HA_HOME, entities(CHUNK + 1), 21, NOW);
    const historyCalls = paths.filter((p) => p.startsWith('history/period/'));
    expect(historyCalls).toHaveLength(2);
    expect(historyCalls[0]).toContain(`filter_entity_id=${entities(CHUNK).join(',')}`);
    expect(historyCalls[1]).toContain(`filter_entity_id=sensor.t${CHUNK}`);
    expect(historyCalls[0]).toContain('minimal_response&no_attributes');
    expect(methods.every((m) => m === undefined || m === 'GET')).toBe(true);
  });

  it('asks the given home, not the one of some request', async () => {
    const other = { ...MAIN_HA_HOME, id: 'abc123def4' };
    await gateway.read(other, ['sensor.t0'], 21, NOW);
    expect(ha.callsTo('fetchOf')[0].args[0]).toBe(other);
  });

  it('answers the wire: the hour grid, the zone, the series and when each sensor was heard from', async () => {
    ha.fetch = async (path) => {
      if (path === 'config') return Response.json({ time_zone: 'Europe/Bucharest' });
      if (path === 'states')
        return Response.json([
          { entity_id: 'sensor.t0', last_reported: hourAgo(1), last_updated: hourAgo(5) },
          { entity_id: 'sensor.other', last_updated: hourAgo(1) },
        ]);
      return Response.json(history('sensor.t0', '20'));
    };
    const wire = await gateway.read(MAIN_HA_HOME, ['sensor.t0'], 21, NOW);
    expect(wire).toMatchObject({
      from: (NOW / HOUR_MS - 21 * 24) * HOUR_MS,
      to: NOW,
      days: 21,
      zone: 'Europe/Bucharest',
      seen: { 'sensor.t0': NOW - HOUR_MS },
    });
    expect(Object.keys(wire.series)).toEqual(['sensor.t0']);
    expect(wire.series['sensor.t0'].v[0]).toBe(20);
    expect(wire.series['sensor.t0'].v).toHaveLength(21 * 24 + 1);
  });

  it('is still useful when the states list cannot be read: only "last heard from" is empty', async () => {
    const answer = ha.fetch;
    ha.fetch = async (path, init) =>
      path === 'states' ? new Response('', { status: 500 }) : answer(path, init);
    const wire = await gateway.read(MAIN_HA_HOME, ['sensor.t0'], 21, NOW);
    expect(wire.seen).toEqual({});
    expect(Object.keys(wire.series)).toEqual(['sensor.t0']);
  });

  it('ignores a states list over its 4 MB cap', async () => {
    const answer = ha.fetch;
    ha.fetch = async (path, init) => (path === 'states' ? bigBody(5) : answer(path, init));
    const wire = await gateway.read(MAIN_HA_HOME, ['sensor.t0'], 21, NOW);
    expect(wire.seen).toEqual({});
  });

  it('has no zone when the config cannot be read', async () => {
    const answer = ha.fetch;
    ha.fetch = async (path, init) =>
      path === 'config' ? new Response('', { status: 500 }) : answer(path, init);
    await expect(gateway.read(MAIN_HA_HOME, ['sensor.t0'], 21, NOW)).resolves.toMatchObject({
      zone: null,
    });
  });

  it('fails with the status when the recorder answers an error', async () => {
    const answer = ha.fetch;
    ha.fetch = async (path, init) =>
      path.startsWith('history/') ? new Response('', { status: 503 }) : answer(path, init);
    await expect(gateway.read(MAIN_HA_HOME, ['sensor.t0'], 21, NOW)).rejects.toThrow(
      'Home Assistant HTTP 503',
    );
  });

  it('refuses a history answer over its 16 MB cap', async () => {
    const answer = ha.fetch;
    ha.fetch = async (path, init) =>
      path.startsWith('history/') ? bigBody(17) : answer(path, init);
    await expect(gateway.read(MAIN_HA_HOME, ['sensor.t0'], 21, NOW)).rejects.toThrow(
      'too large to read here',
    );
  });
});
