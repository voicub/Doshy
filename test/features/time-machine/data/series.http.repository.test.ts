import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import { SeriesHttpRepository } from '@/features/time-machine/data/series.http.repository';
import type { SeriesBundle } from '@/features/time-machine/domain/series.model';

const realFetch = globalThis.fetch;
const bundle: SeriesBundle = {
  from: 1,
  to: 2,
  series: { 'light.a': { kind: 'state', t: [1], s: ['on'], source: 'history' } },
};

type Sent = { url: string; init: RequestInit | undefined };
function stubFetch(answer: (init?: RequestInit) => Promise<Response> | Response): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), init });
    return answer(init);
  }) as typeof fetch;
  return sent;
}

beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('SeriesHttpRepository.load', () => {
  it('asks /api/ha/series with the keys, whole-ms window and default points, uncached, and returns the checked bundle', async () => {
    const sent = stubFetch(() => Response.json(bundle));
    const got = await new SeriesHttpRepository().load({ entities: ['sensor.a', 'light.a|brightness'], from: 1000.4, to: 2000.6 });
    const q = new URL(sent[0].url, 'http://doshy.test');
    expect(q.pathname).toBe('/api/ha/series');
    expect(Object.fromEntries(q.searchParams)).toEqual({ entities: 'sensor.a,light.a|brightness', from: '1000', to: '2001', points: '240' });
    expect(sent[0].init?.cache).toBe('no-store');
    expect(got).toEqual(bundle);
  });

  it('sends custom points and the home on screen', async () => {
    bindHomeScope(new FakeHomeScope('cabin'));
    const sent = stubFetch(() => Response.json(bundle));
    await new SeriesHttpRepository().load({ entities: ['sensor.a'], from: 1, to: 2, points: 60 });
    expect(new URL(sent[0].url, 'http://doshy.test').searchParams.get('points')).toBe('60');
    expect(new Headers(sent[0].init?.headers).get(HOME_HEADER)).toBe('cabin');
  });

  it("rejects with the server's sentence", async () => {
    stubFetch(() => Response.json({ error: 'to must be after from' }, { status: 400 }));
    await expect(new SeriesHttpRepository().load({ entities: ['sensor.a'], from: 2, to: 1 })).rejects.toThrow('to must be after from');
  });

  it('rejects with the HTTP status when the body is not JSON', async () => {
    stubFetch(() => new Response('boom', { status: 500 }));
    await expect(new SeriesHttpRepository().load({ entities: ['sensor.a'], from: 1, to: 2 })).rejects.toThrow('HTTP 500');
  });

  it('rejects when the answer is not a series bundle', async () => {
    stubFetch(() => Response.json({ nope: true }));
    await expect(new SeriesHttpRepository().load({ entities: ['sensor.a'], from: 1, to: 2 })).rejects.toThrow('The history answer was not in the expected shape');
  });

  it("rejects when the caller's signal aborts", async () => {
    stubFetch(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal?.aborted) reject(signal.reason);
          signal?.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    const controller = new AbortController();
    const pending = new SeriesHttpRepository().load({ entities: ['sensor.a'], from: 1, to: 2 }, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
