import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { HaAreasGateway, areasFromRows } from '@/features/devices/data/ha-areas.gateway';

describe('areasFromRows', () => {
  it('maps areas and the area of each entity', () => {
    expect(
      areasFromRows([
        { id: 'kitchen', name: 'Kitchen', entities: ['light.a', 'switch.b'] },
        { id: 'hall', name: 'Hall', entities: ['light.c'] },
      ]),
    ).toEqual({
      areas: [
        { id: 'kitchen', name: 'Kitchen' },
        { id: 'hall', name: 'Hall' },
      ],
      entityArea: { 'light.a': 'kitchen', 'switch.b': 'kitchen', 'light.c': 'hall' },
    });
  });

  it('falls back to the id for a missing name and skips non string entities', () => {
    expect(areasFromRows([{ id: 'attic', name: null, entities: ['light.a', 4, null] }])).toEqual({
      areas: [{ id: 'attic', name: 'attic' }],
      entityArea: { 'light.a': 'attic' },
    });
  });

  it('skips rows that are not areas', () => {
    expect(
      areasFromRows([null, 'x', { name: 'no id', entities: [] }, { id: 3, entities: [] }, { id: 'a' }, { id: 'ok', entities: [] }]),
    ).toEqual({ areas: [{ id: 'ok', name: 'ok' }], entityArea: {} });
  });

  it('answers empty for something that is not a list', () => {
    expect(areasFromRows({ message: 'x' })).toEqual({ areas: [], entityArea: {} });
  });
});

describe('HaAreasGateway', () => {
  let ha: FakeHomeAssistantService;
  let gateway: HaAreasGateway;
  let seen: { path: string; init?: RequestInit }[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    ha = new FakeHomeAssistantService();
    seen = [];
    ha.fetch = async (path, init) => (
      seen.push({ path, init }),
      new Response(JSON.stringify([{ id: 'k', name: 'Kitchen', entities: ['light.a'] }]))
    );
    gateway = new HaAreasGateway(ha);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('posts the template and returns the areas', async () => {
    const out = await gateway.read(MAIN_HA_HOME);
    expect(out).toEqual({ areas: [{ id: 'k', name: 'Kitchen' }], entityArea: { 'light.a': 'k' } });
    expect(seen[0].path).toBe('template');
    expect(seen[0].init?.method).toBe('POST');
    expect(JSON.parse(String(seen[0].init?.body)).template).toContain('area_entities');
  });

  it('caches per home for a minute', async () => {
    await Promise.all([gateway.read(MAIN_HA_HOME), gateway.read(MAIN_HA_HOME)]);
    vi.advanceTimersByTime(59_000);
    await gateway.read(MAIN_HA_HOME);
    expect(seen).toHaveLength(1);
    await gateway.read({ ...MAIN_HA_HOME, id: 'abc123def4' });
    expect(seen).toHaveLength(2);
    vi.advanceTimersByTime(2_000);
    await gateway.read(MAIN_HA_HOME);
    expect(seen).toHaveLength(3);
  });

  it('throws on a non ok answer and does not cache it', async () => {
    ha.fetch = async () => new Response('', { status: 500 });
    await expect(gateway.read(MAIN_HA_HOME)).rejects.toThrow('Home Assistant HTTP 500');
    ha.fetch = async () => new Response('[]');
    await expect(gateway.read(MAIN_HA_HOME)).resolves.toEqual({ areas: [], entityArea: {} });
  });

  it('serves the last list while Home Assistant fails, logs once, and gives up after 30 minutes', async () => {
    await gateway.read(MAIN_HA_HOME);
    vi.advanceTimersByTime(61_000);
    ha.fetch = async () => new Response('', { status: 503 });
    const both = await Promise.all([gateway.read(MAIN_HA_HOME), gateway.read(MAIN_HA_HOME)]);
    expect(both[0].areas).toEqual([{ id: 'k', name: 'Kitchen' }]);
    expect(vi.mocked(console.error)).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30 * 60_000);
    await expect(gateway.read(MAIN_HA_HOME)).rejects.toThrow('Home Assistant HTTP 503');
  });
});
