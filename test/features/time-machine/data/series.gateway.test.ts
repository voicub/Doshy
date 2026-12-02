import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeSocket } from './ha-socket.harness';
import type { SeriesGateway } from '@/features/time-machine/data/series.gateway';
import type { NumericSeries, StateSeries } from '@/features/time-machine/domain/series.model';

const NOW = Date.UTC(2026, 5, 10, 12, 0, 0);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FROM = NOW - 10 * DAY;
const iso = (t: number) => new Date(t).toISOString();

type Rows = Record<string, [number, string][]>;
/** What the recorder holds: 'sensor.full' reaches back to FROM, 'sensor.old' starts 3 days in, 'sensor.none' has nothing, 'light.x' is words. */
const HISTORY: Rows = {
  'sensor.full': [[FROM, '1'], [FROM + 5 * DAY, '3']],
  'sensor.old': [[FROM + 3 * DAY, '2']],
  'sensor.none': [],
  'light.x': [[FROM, 'on']],
  'climate.c': [[FROM, 'heat']],
};
const STATS = {
  'sensor.old': [{ start: FROM, end: FROM + HOUR, mean: 5, min: 4, max: 6, state: 5 }],
  'sensor.none': [{ start: iso(FROM), end: iso(FROM + HOUR), mean: null, min: null, max: null, state: 9 }],
};

let ha: FakeHomeAssistantService;
let paths: string[];
let load: SeriesGateway;

async function make(socket: unknown = FakeSocket) {
  vi.stubGlobal('WebSocket', socket);
  vi.resetModules();
  const { SeriesGateway } = await import('@/features/time-machine/data/series.gateway');
  return new SeriesGateway(ha);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  ha = new FakeHomeAssistantService();
  paths = [];
  ha.fetch = async (path) => {
    paths.push(path);
    const ids = decodeURIComponent(/filter_entity_id=([^&]+)/.exec(path)?.[1] ?? '').split(',');
    const withAttrs = !path.includes('minimal_response');
    return Response.json(
      ids.map((id) =>
        HISTORY[id].map(([t, state], i) => ({
          ...(i === 0 || withAttrs ? { entity_id: id } : {}),
          state,
          last_updated: iso(t),
          ...(withAttrs ? { attributes: { unit_of_measurement: 'W', hvac_action: i ? 'idle' : 'heating' } } : {}),
        })),
      ),
    );
  };
  FakeSocket.reset();
  FakeSocket.reply = (m) =>
    m.type === 'recorder/statistics_during_period'
      ? STATS
      : [{ statistic_id: 'sensor.old', statistics_unit_of_measurement: 'kW' }];
  load = await make();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const KEYS = ['sensor.full', 'sensor.old', 'sensor.none', 'light.x'];
const ask = (keys = KEYS, from = FROM, to = NOW, home = ha.home) => load.load(home, keys, from, to, 240);

describe('SeriesGateway.load', () => {
  it('asks Home Assistant history once: one minimal query when no attribute is wanted', async () => {
    await ask();
    expect(paths).toHaveLength(1);
    expect(paths[0]).toContain(`history/period/${iso(FROM)}?filter_entity_id=sensor.full,sensor.old,sensor.none,light.x&minimal_response&no_attributes`);
    expect(paths[0]).toContain('significant_changes_only=0');
    expect(ha.callsTo('fetchOf')[0].args[0]).toBe(ha.home);
  });

  it('asks a pair of queries when an attribute is wanted: with attributes for that entity only', async () => {
    const out = await ask(['sensor.full', 'climate.c|hvac_action', 'climate.c']);
    expect(paths).toHaveLength(2);
    expect(paths[0]).toContain('filter_entity_id=climate.c&end_time');
    expect(paths[0]).not.toContain('minimal_response');
    expect(paths[1]).toContain('filter_entity_id=sensor.full&minimal_response&no_attributes');
    expect((out.series['climate.c|hvac_action'] as StateSeries).s).toEqual(['heating']);
    expect((out.series['climate.c'] as StateSeries).s).toEqual(['heat']);
  });

  it('asks long-term statistics once, only for the entities the recorder does not reach back for', async () => {
    const out = await ask();
    const commands = FakeSocket.commands();
    expect(commands.map((c) => c.type).sort()).toEqual(['recorder/get_statistics_metadata', 'recorder/statistics_during_period']);
    const during = commands.find((c) => c.type === 'recorder/statistics_during_period');
    expect(during).toMatchObject({
      start_time: iso(FROM),
      end_time: iso(NOW), // sensor.none has no rows: up to `to`
      statistic_ids: ['sensor.old', 'sensor.none'],
      period: 'hour',
      types: ['mean', 'min', 'max', 'state'],
    });
    expect(FakeSocket.opened[0].url).toBe('ws://ha.local:8123/api/websocket');
    const old = out.series['sensor.old'] as NumericSeries;
    expect(old).toMatchObject({ source: 'mixed', unit: 'kW' });
    expect(old.v[0]).toBe(5);
    expect(old.v[old.v.length - 1]).toBe(2);
    const none = out.series['sensor.none'] as NumericSeries;
    expect(none).toMatchObject({ source: 'statistics' });
    expect(none).not.toHaveProperty('unit');
    expect(none.v).toEqual([9]);
    expect(out.series['sensor.full']).toMatchObject({ source: 'history' });
    expect(out.series['light.x']).toMatchObject({ kind: 'state', s: ['on'] });
    expect(out).toMatchObject({ from: FROM, to: NOW });
  });

  it('asks the statistics up to the latest first row when every asked entity has rows', async () => {
    await ask(['sensor.old']);
    const during = FakeSocket.commands().find((c) => c.type === 'recorder/statistics_during_period');
    expect(during?.end_time).toBe(iso(FROM + 3 * DAY));
  });

  it('asks daily statistics for a window over 60 days', async () => {
    await ask(['sensor.old'], NOW - 100 * DAY);
    const during = FakeSocket.commands().find((c) => c.type === 'recorder/statistics_during_period');
    expect(during?.period).toBe('day');
  });

  it('does not open a socket when no entity needs statistics, or the window is recent', async () => {
    await ask(['sensor.full', 'light.x']);
    await ask(['sensor.none'], NOW - 20 * HOUR);
    expect(FakeSocket.opened).toHaveLength(0);
  });

  it('answers without a statistics entity that has nothing at all', async () => {
    FakeSocket.reply = () => ({});
    const out = await ask(['sensor.none']);
    expect(out.series).toEqual({});
  });

  it('does not fail when Home Assistant refuses the statistics: the entities stay as the recorder has them', async () => {
    FakeSocket.reply = () => ({ error: true });
    const out = await ask();
    expect(Object.keys(out.series).sort()).toEqual(['light.x', 'sensor.full', 'sensor.old']);
    expect(out.series['sensor.old']).toMatchObject({ source: 'history' });
    expect((out.series['sensor.old'] as NumericSeries).gaps[0][0]).toBe(FROM);
  });

  it('does not fail when the websocket cannot be opened', async () => {
    load = await make(
      class {
        constructor() {
          throw new Error('refused');
        }
      },
    );
    const out = await ask();
    expect(out.series['sensor.old']).toMatchObject({ source: 'history' });
  });

  it('keeps the statistics when only the units are refused', async () => {
    FakeSocket.reply = (m) => (m.type === 'recorder/statistics_during_period' ? STATS : { error: true });
    const out = await ask(['sensor.old']);
    expect(out.series['sensor.old']).toMatchObject({ source: 'mixed' });
    expect(out.series['sensor.old']).not.toHaveProperty('unit');
  });

  it('answers a second call for the same keys and window (to the minute) from the cache', async () => {
    const first = await ask();
    const second = await ask([...KEYS].reverse(), FROM + 10_000, NOW + 10_000);
    expect(second).toBe(first);
    expect(paths).toHaveLength(1);
    expect(FakeSocket.opened).toHaveLength(2);
  });

  it('shares one fetch between callers that ask together', async () => {
    await Promise.all([ask(), ask()]);
    expect(paths).toHaveLength(1);
  });

  it('asks again for another home, window, key list or points, and after 30 s', async () => {
    await ask(['sensor.full']);
    await ask(['sensor.full'], FROM, NOW, { ...ha.home, id: 'cabin' });
    await ask(['sensor.full'], FROM - 2 * 60_000);
    await ask(['sensor.full', 'light.x']);
    await load.load(ha.home, ['sensor.full'], FROM, NOW, 100);
    expect(paths).toHaveLength(5);
    vi.setSystemTime(NOW + 29_000);
    await ask(['sensor.full']);
    expect(paths).toHaveLength(5);
    vi.setSystemTime(NOW + 31_000);
    await ask(['sensor.full']);
    expect(paths).toHaveLength(6);
  });

  it('throws the Home Assistant status when it answers not ok, and does not cache it', async () => {
    const ok = ha.fetch;
    ha.fetch = async () => new Response('nope', { status: 503 });
    await expect(ask(['sensor.full'])).rejects.toThrow('Home Assistant HTTP 503');
    ha.fetch = ok;
    await expect(ask(['sensor.full'])).resolves.toMatchObject({ to: NOW });
  });
});
