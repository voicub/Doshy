import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { HttpError } from '@/core/services/http/http.errors';
import { liveStates, type MirrorSnapshot } from '@/core/services/home-assistant/ha-state-mirror.utils';
import { HaStatesGateway, snapshotOf } from '@/features/devices/data/ha-states.gateway';

vi.mock('@/core/services/home-assistant/ha-state-mirror.utils', () => ({ liveStates: vi.fn(() => null) }));

const req = new Request('http://doshy.test/api/ha/states');
const light = (state: string) => ({ entity_id: 'light.a', state, attributes: {} });
const clearCache = () => {
  delete (globalThis as { __doshyStatesShared?: unknown }).__doshyStatesShared;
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
    vi.mocked(liveStates).mockReturnValue(null);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    ha = new FakeHomeAssistantService();
    asked = 0;
    ha.fetch = async () => Response.json([light(asked++ === 0 ? 'on' : 'off')]);
    gateway = new HaStatesGateway(ha);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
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

  it('serves the last list as stale while Home Assistant fails, keeps its ETag, and logs one line for a burst', async () => {
    const good = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(good.staleAt).toBeUndefined();
    const readAt = Date.now();
    vi.advanceTimersByTime(5000);
    ha.fetch = async () => new Response('', { status: 503 });
    const burst = await Promise.all([1, 2, 3, 4, 5].map(() => gateway.snapshot(MAIN_HA_HOME, req)));
    for (const b of burst) expect(b).toEqual({ ...good, staleAt: readAt });
    expect(vi.mocked(console.error)).toHaveBeenCalledTimes(1);
    expect(ha.callsTo('note').at(-1)?.args[2]).toBeInstanceOf(Error);
  });

  it('gives up on a list older than 5 minutes and leaves Home Assistant alone after three failures', async () => {
    await gateway.snapshot(MAIN_HA_HOME, req);
    vi.advanceTimersByTime(5 * 60_000 + 1000);
    let calls = 0;
    ha.fetch = async () => (calls++, new Response('', { status: 503 }));
    for (let i = 0; i < 3; i++) await expect(gateway.snapshot(MAIN_HA_HOME, req)).rejects.toThrow('HTTP 503');
    await expect(gateway.snapshot(MAIN_HA_HOME, req)).rejects.toThrow('HTTP 503');
    expect(calls).toBe(3);
  });

  it('gives shared() the same stale protection', async () => {
    await gateway.shared('main', async () => [light('on')]);
    vi.advanceTimersByTime(5000);
    const stale = await gateway.shared('main', async () => Promise.reject(new Error('down')));
    expect(stale.staleAt).toBeDefined();
    expect(JSON.parse(stale.body)).toHaveLength(1);
  });
});

describe('HaStatesGateway with the live copy', () => {
  let ha: FakeHomeAssistantService;
  let gateway: HaStatesGateway;
  let live: MirrorSnapshot;
  let fetched: number;

  beforeEach(() => {
    vi.useFakeTimers();
    clearCache();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    live = { list: [light('on')], version: 1, syncedAt: Date.now() };
    vi.mocked(liveStates).mockImplementation(() => live);
    ha = new FakeHomeAssistantService();
    fetched = 0;
    ha.fetch = async () => (fetched++, Response.json([light('rest')]));
    gateway = new HaStatesGateway(ha);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.mocked(liveStates).mockReturnValue(null);
    clearCache();
  });

  it('answers from the live copy without asking Home Assistant, and says the home answers', async () => {
    const snap = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(fetched).toBe(0);
    expect(snap).toEqual(snapshotOf([light('on')]));
    expect(ha.callsTo('note')[0].args).toEqual([req.url, MAIN_HA_HOME, null]);
  });

  it('lets go of the shaped copy of a home nobody has asked about for five minutes', async () => {
    const shared = globalThis as { __doshyStatesShared?: { shaped: { size: number } } }; // the gateway's state lives on globalThis
    const kept = () => shared.__doshyStatesShared?.shaped.size;
    await gateway.snapshot(MAIN_HA_HOME, req);
    expect(kept()).toBe(1);
    vi.advanceTimersByTime(5 * 60_000 - 1);
    expect(kept()).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(kept()).toBe(0);
  });

  it('hands out the very same snapshot while nothing changed, and shapes a change at most once a second', async () => {
    const a = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(await gateway.snapshot(MAIN_HA_HOME, req)).toBe(a);
    live = { ...live, list: [light('off')], version: 2 };
    expect(await gateway.snapshot(MAIN_HA_HOME, req)).toBe(a);
    vi.advanceTimersByTime(1000);
    const b = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(b).not.toBe(a);
    expect(b.etag).not.toBe(a.etag);
    expect(await gateway.snapshot(MAIN_HA_HOME, req)).toBe(b);
  });

  it('keeps one shaped copy per home', async () => {
    const other = { ...MAIN_HA_HOME, id: 'abc123def4' };
    const [a, b] = await Promise.all([gateway.snapshot(MAIN_HA_HOME, req), gateway.snapshot(other, req)]);
    expect(a.etag).not.toBe(b.etag);
    expect(a.body).toBe(b.body);
  });

  it('asks Home Assistant for the next reads after forget(): the live copy may not have heard the change yet', async () => {
    await gateway.snapshot(MAIN_HA_HOME, req);
    gateway.forget();
    const after = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(fetched).toBe(1);
    expect(JSON.parse(after.body)[0].state).toBe('rest');
    vi.advanceTimersByTime(1600);
    const later = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(fetched).toBe(1);
    expect(JSON.parse(later.body)[0].state).toBe('on');
  });

  it('falls back to REST while the live copy is not ready', async () => {
    vi.mocked(liveStates).mockReturnValue(null);
    await gateway.snapshot(MAIN_HA_HOME, req);
    expect(fetched).toBe(1);
  });

  it('still has the live list as a stale answer when Home Assistant stops answering after hours of live serving', async () => {
    for (let i = 0; i < 12; i++) {
      await gateway.snapshot(MAIN_HA_HOME, req);
      vi.advanceTimersByTime(60_000);
    }
    const seenAt = Date.now() - 60_000;
    vi.mocked(liveStates).mockReturnValue(null);
    ha.fetch = async () => new Response('', { status: 503 });
    const served = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(served.staleAt).toBe(seenAt);
    expect(JSON.parse(served.body)[0].state).toBe('on');
    vi.advanceTimersByTime(5 * 60_000);
    await expect(gateway.snapshot(MAIN_HA_HOME, req)).rejects.toThrow('HTTP 503');
  });

  it('prefers the live list to an older REST copy when the REST copy is stale', async () => {
    vi.mocked(liveStates).mockReturnValue(null);
    await gateway.snapshot(MAIN_HA_HOME, req); // REST: 'rest'
    vi.mocked(liveStates).mockImplementation(() => live);
    vi.advanceTimersByTime(30_000);
    await gateway.snapshot(MAIN_HA_HOME, req); // live: 'on'
    const seenAt = Date.now();
    vi.mocked(liveStates).mockReturnValue(null);
    vi.advanceTimersByTime(5000);
    ha.fetch = async () => new Response('', { status: 503 });
    const served = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(served.staleAt).toBe(seenAt);
    expect(JSON.parse(served.body)[0].state).toBe('on');
  });

  it('keeps the live list as the fallback across forget(): a toggle followed by an outage serves it, marked stale', async () => {
    await gateway.snapshot(MAIN_HA_HOME, req);
    const seenAt = Date.now();
    vi.advanceTimersByTime(10);
    gateway.forget();
    ha.fetch = async () => new Response('', { status: 503 });
    const served = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(served.staleAt).toBe(seenAt);
    expect(JSON.parse(served.body)[0].state).toBe('on');
  });

  it('never serves the live fallback in place of a refusal (HttpError)', async () => {
    await gateway.snapshot(MAIN_HA_HOME, req);
    const refusal = new HttpError(409, 'token', 'Enter the token again');
    vi.advanceTimersByTime(2000);
    await expect(gateway.shared('main', () => Promise.reject(refusal))).rejects.toBe(refusal);
  });

  it('shapes again for a restarted mirror even when its version number is the same', async () => {
    const a = await gateway.snapshot(MAIN_HA_HOME, req);
    vi.advanceTimersByTime(60_000);
    live = { list: [light('off')], version: 1, syncedAt: Date.now() }; // a new mirror counts from the start again
    const b = await gateway.snapshot(MAIN_HA_HOME, req);
    expect(b.etag).not.toBe(a.etag);
    expect(JSON.parse(b.body)[0].state).toBe('off');
  });
});
