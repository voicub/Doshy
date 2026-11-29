import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeHomeAssistantService,
  MAIN_HA_HOME,
} from '@test/core/services/home-assistant/home-assistant.service.fake';
import { HistoryGateway } from '@/features/live/data/history.gateway';

const NOW = Date.UTC(2025, 0, 2, 12);
const HOUR_MS = 3_600_000;
const CABIN = { ...MAIN_HA_HOME, id: 'cabin' };

const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();
const entry = (entity_id: string, state: string, minutesAgo: number, attributes = {}) => ({
  entity_id,
  state,
  attributes,
  last_updated: at(minutesAgo),
});
const haAnswer = [
  [entry('sensor.a', '20', 120), entry('sensor.a', '22', 60)],
  [entry('light.b', 'off', 120), entry('light.b', 'on', 60, { brightness: 120 })],
];

describe('HistoryGateway', () => {
  let ha: FakeHomeAssistantService;
  let gateway: HistoryGateway;
  let urls: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    ha = new FakeHomeAssistantService();
    urls = [];
    ha.fetch = async (path) => (urls.push(path), Response.json(haAnswer));
    gateway = new HistoryGateway(ha);
  });
  afterEach(() => vi.useRealTimers());

  it('asks the history of the window with the minimal flags', async () => {
    await gateway.load(MAIN_HA_HOME, ['sensor.a', 'light.b'], [], 6, 240);
    expect(urls).toEqual([
      `history/period/${new Date(NOW - 6 * HOUR_MS).toISOString()}?filter_entity_id=sensor.a,light.b&minimal_response&end_time=${encodeURIComponent(new Date(NOW).toISOString())}&significant_changes_only=0&no_attributes`,
    ]);
  });

  it('asks for attributes when attrs are requested', async () => {
    await gateway.load(MAIN_HA_HOME, ['light.b'], ['brightness'], 1, 240);
    expect(urls[0]).not.toContain('no_attributes');
  });

  it('answers the window and the parsed series, attrs keyed entity|attr', async () => {
    const got = await gateway.load(MAIN_HA_HOME, ['sensor.a', 'light.b'], ['brightness'], 6, 240);
    expect(got.to).toBe(NOW);
    expect(got.from).toBe(NOW - 6 * HOUR_MS);
    expect(got.series['sensor.a']).toEqual({
      kind: 'num',
      t: [NOW - 120 * 60_000, NOW - 60 * 60_000],
      v: [20, 22],
    });
    expect(got.series['light.b']).toEqual({
      kind: 'state',
      changes: [
        { t: NOW - 120 * 60_000, s: 'off' },
        { t: NOW - 60 * 60_000, s: 'on' },
      ],
    });
    expect(got.series['light.b|brightness']).toEqual({
      kind: 'state',
      changes: [{ t: NOW - 60 * 60_000, s: '120' }],
    });
  });

  it('resamples a numeric entity down to the points asked', async () => {
    ha.fetch = async () =>
      Response.json([
        Array.from({ length: 100 }, (_, i) => entry('sensor.a', String(i), 100 - i)),
      ]);
    const got = await gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 2, 20);
    const series = got.series['sensor.a'];
    expect(series.kind === 'num' && series.t.length).toBeLessThanOrEqual(20);
  });

  it('asks Home Assistant once per query for 30 s, whatever the order of entities and attrs', async () => {
    const first = await gateway.load(MAIN_HA_HOME, ['sensor.a', 'light.b'], ['x', 'y'], 6, 240);
    vi.advanceTimersByTime(29_000);
    const again = await gateway.load(MAIN_HA_HOME, ['light.b', 'sensor.a'], ['y', 'x'], 6, 240);
    expect(urls).toHaveLength(1);
    expect(again).toBe(first);
  });

  it('keeps separate answers per home, hours and points', async () => {
    const ask = (home = MAIN_HA_HOME, hours = 6, points = 240) =>
      gateway.load(home, ['sensor.a'], [], hours, points);
    await ask();
    await ask(CABIN);
    await ask(MAIN_HA_HOME, 7);
    await ask(MAIN_HA_HOME, 6, 100);
    expect(urls).toHaveLength(4);
  });

  it('shares one fetch between callers that ask together', async () => {
    const [a, b] = await Promise.all([
      gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 6, 240),
      gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 6, 240),
    ]);
    expect(urls).toHaveLength(1);
    expect(a).toBe(b);
  });

  it('asks again once 30 s have passed, for a new window', async () => {
    const first = await gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 6, 240);
    vi.advanceTimersByTime(30_000);
    const later = await gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 6, 240);
    expect(urls).toHaveLength(2);
    expect(later.to).toBe(first.to + 30_000);
  });

  it('throws when Home Assistant answers not ok, and does not keep the failure', async () => {
    ha.fetch = async () => new Response('down', { status: 503 });
    await expect(gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 6, 240)).rejects.toThrow(
      'Home Assistant HTTP 503',
    );
    ha.fetch = async () => Response.json(haAnswer);
    await expect(gateway.load(MAIN_HA_HOME, ['sensor.a'], [], 6, 240)).resolves.toMatchObject({
      to: NOW,
    });
  });
});
