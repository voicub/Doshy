import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { HaStatesGateway, snapshotOf } from '@/features/devices/data/ha-states.gateway';

const req = new Request('http://doshy.test/api/ha/states');
const light = (state: string) => ({ entity_id: 'light.a', state, attributes: {} });
const clearCache = () => {
  delete (globalThis as { __doshyStates?: unknown }).__doshyStates;
};

describe('snapshotOf', () => {
  it('cuts the list down to the known attributes', () => {
    const { body } = snapshotOf([
      { entity_id: 'light.a', state: 'on', attributes: { friendly_name: 'A', brightness: 3, junk: 1 } },
    ]);
    expect(JSON.parse(body)).toEqual([
      { entity_id: 'light.a', state: 'on', attributes: { friendly_name: 'A', brightness: 3 } },
    ]);
  });

  it('gives the same ETag for the same content and a new one when it changes', () => {
    const a = snapshotOf([light('on')]);
    expect(snapshotOf([light('on')]).etag).toBe(a.etag);
    expect(snapshotOf([light('off')]).etag).not.toBe(a.etag);
  });

  it('gives identical lists of two homes identical bodies but different ETags', () => {
    const main = snapshotOf([light('on')]);
    const other = snapshotOf([light('on')], 'abc123def4');
    expect(other.body).toBe(main.body);
    expect(other.etag).not.toBe(main.etag);
  });
});

describe('HaStatesGateway', () => {
  let ha: FakeHomeAssistantService;
  let gateway: HaStatesGateway;
  let asked: number;

  beforeEach(() => {
    vi.useFakeTimers();
    clearCache();
    ha = new FakeHomeAssistantService();
    asked = 0;
    ha.fetch = async () => Response.json([light(asked++ === 0 ? 'on' : 'off')]);
    gateway = new HaStatesGateway(ha);
  });
  afterEach(() => {
    vi.useRealTimers();
    clearCache();
  });

  it('asks the states path of the home and notes success with null', async () => {
    const paths: string[] = [];
    ha.fetch = async (path) => (paths.push(path), Response.json([light('on')]));
    const snap = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(paths).toEqual(['states']);
    expect(JSON.parse(snap.body)).toHaveLength(1);
    expect(ha.callsTo('note')[0].args).toEqual([req.url, MAIN_HA_HOME, null]);
  });

  it('lets concurrent readers share one fetch and keeps the copy for a second', async () => {
    const [a, b] = await Promise.all([gateway.snapshot(MAIN_HA_HOME, req), gateway.snapshot(MAIN_HA_HOME, req)]);
    expect(asked).toBe(1);
    expect(a.etag).toBe(b.etag);
    vi.advanceTimersByTime(900);
    await gateway.snapshot(MAIN_HA_HOME, req);
    expect(asked).toBe(1);
    vi.advanceTimersByTime(200);
    const later = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(asked).toBe(2);
    expect(later.etag).not.toBe(a.etag);
  });

  it('asks again after forget()', async () => {
    const a = await gateway.snapshot(MAIN_HA_HOME, req);
    gateway.forget();
    const b = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(asked).toBe(2);
    expect(b.etag).not.toBe(a.etag);
  });

  it('keeps one copy per home', async () => {
    const other = { ...MAIN_HA_HOME, id: 'abc123def4' };
    const [a, b] = await Promise.all([gateway.snapshot(MAIN_HA_HOME, req), gateway.snapshot(other, req)]);
    expect(asked).toBe(2);
    expect(a.etag).not.toBe(b.etag);
  });

  it('notes a non ok answer with the error, throws it and does not cache it', async () => {
    ha.fetch = async () => new Response('', { status: 503 });
    await expect(gateway.snapshot(MAIN_HA_HOME, req)).rejects.toThrow('Home Assistant HTTP 503');
    const noted = ha.callsTo('note')[0].args;
    expect(noted[2]).toBeInstanceOf(Error);
    expect((noted[2] as Error).message).toBe('Home Assistant HTTP 503');
    ha.fetch = async () => Response.json([light('on')]);
    await expect(gateway.snapshot(MAIN_HA_HOME, req)).resolves.toBeDefined();
  });

  it('notes a network failure and rethrows it', async () => {
    const boom = new Error('ECONNREFUSED');
    ha.fetch = async () => {
      throw boom;
    };
    await expect(gateway.snapshot(MAIN_HA_HOME, req)).rejects.toBe(boom);
    expect(ha.callsTo('note')[0].args[2]).toBe(boom);
  });

  it('refuses an answer that is not a list', async () => {
    ha.fetch = async () => Response.json({ message: '401: Unauthorized' });
    await expect(gateway.snapshot(MAIN_HA_HOME, req)).rejects.toThrow(/unexpected/);
  });

  it('shared() caches whatever the loader gives under the home id', async () => {
    let n = 0;
    const load = async () => (n++, [light('on')]);
    await Promise.all([gateway.shared('main', load), gateway.shared('main', load)]);
    expect(n).toBe(1);
  });
});
