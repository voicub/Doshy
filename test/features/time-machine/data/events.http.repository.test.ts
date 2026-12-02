import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import { EventsHttpRepository } from '@/features/time-machine/data/events.http.repository';

const realFetch = globalThis.fetch;
const wire = { from: 1, to: 2, entries: [{ t: 5, entity: 'light.a', state: 'on', by: 'Ann' }], truncated: false };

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

describe('EventsHttpRepository.load', () => {
  it('asks /api/ha/logbook with the ids and a whole-ms window, uncached, and returns the checked wire', async () => {
    const sent = stubFetch(() => Response.json(wire));
    const got = await new EventsHttpRepository().load({ entities: ['light.a', 'lock.door'], from: 10.2, to: 20.7 });
    const q = new URL(sent[0].url, 'http://doshy.test');
    expect(q.pathname).toBe('/api/ha/logbook');
    expect(Object.fromEntries(q.searchParams)).toEqual({ entities: 'light.a,lock.door', from: '10', to: '21' });
    expect(sent[0].init?.cache).toBe('no-store');
    expect(got).toEqual(wire);
  });

  it('adds the home on screen', async () => {
    bindHomeScope(new FakeHomeScope('cabin'));
    const sent = stubFetch(() => Response.json(wire));
    await new EventsHttpRepository().load({ entities: ['light.a'], from: 1, to: 2 });
    expect(new Headers(sent[0].init?.headers).get(HOME_HEADER)).toBe('cabin');
  });

  it("rejects with the server's sentence", async () => {
    stubFetch(() => Response.json({ error: 'at most 40 entities' }, { status: 400 }));
    await expect(new EventsHttpRepository().load({ entities: ['light.a'], from: 1, to: 2 })).rejects.toThrow('at most 40 entities');
  });

  it('rejects with the HTTP status when the body is not JSON', async () => {
    stubFetch(() => new Response('boom', { status: 502 }));
    await expect(new EventsHttpRepository().load({ entities: ['light.a'], from: 1, to: 2 })).rejects.toThrow('HTTP 502');
  });

  it('rejects when the answer is not a logbook wire', async () => {
    stubFetch(() => Response.json([]));
    await expect(new EventsHttpRepository().load({ entities: ['light.a'], from: 1, to: 2 })).rejects.toThrow('The logbook answer was not in the expected shape');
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
    const pending = new EventsHttpRepository().load({ entities: ['light.a'], from: 1, to: 2 }, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
