import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import { HistoryHttpRepository } from '@/features/live/data/history.http.repository';
import type { HistoryResult } from '@/features/live/domain/history.repository.interface';

const realFetch = globalThis.fetch;
const result: HistoryResult = {
  from: 1,
  to: 2,
  series: { 'sensor.a': { kind: 'num', t: [1], v: [3] } },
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

describe('HistoryHttpRepository.fetchHistory', () => {
  it('asks /api/ha/history with the default points, uncached, and returns the answer', async () => {
    const sent = stubFetch(() => Response.json(result));
    const got = await new HistoryHttpRepository().fetchHistory(['sensor.a', 'sensor.b'], 24);
    expect(sent).toHaveLength(1);
    expect(decodeURIComponent(sent[0].url)).toBe(
      '/api/ha/history?entities=sensor.a,sensor.b&hours=24&points=240',
    );
    expect(sent[0].init?.cache).toBe('no-store');
    expect(got).toEqual(result);
  });

  it('sends custom points and attrs', async () => {
    const sent = stubFetch(() => Response.json(result));
    await new HistoryHttpRepository().fetchHistory(['light.a'], 48, {
      points: 100,
      attrs: ['brightness', 'color_temp'],
    });
    const q = new URL(sent[0].url, 'http://doshy.test').searchParams;
    expect(Object.fromEntries(q)).toEqual({
      entities: 'light.a',
      hours: '48',
      points: '100',
      attrs: 'brightness,color_temp',
    });
  });

  it('leaves the attrs parameter out when there are none', async () => {
    const sent = stubFetch(() => Response.json(result));
    await new HistoryHttpRepository().fetchHistory(['light.a'], 1, { attrs: [] });
    expect(sent[0].url).not.toContain('attrs');
  });

  it('adds the home on screen', async () => {
    bindHomeScope(new FakeHomeScope('cabin'));
    const sent = stubFetch(() => Response.json(result));
    await new HistoryHttpRepository().fetchHistory(['light.a'], 1);
    expect(new Headers(sent[0].init?.headers).get(HOME_HEADER)).toBe('cabin');
  });

  it("rejects with the server's sentence", async () => {
    stubFetch(() => Response.json({ error: 'hours must be 1..720' }, { status: 400 }));
    await expect(new HistoryHttpRepository().fetchHistory(['light.a'], 0)).rejects.toThrow(
      'hours must be 1..720',
    );
  });

  it('rejects with the HTTP status when the body is not JSON', async () => {
    stubFetch(() => new Response('boom', { status: 500 }));
    await expect(new HistoryHttpRepository().fetchHistory(['light.a'], 1)).rejects.toThrow(
      'HTTP 500',
    );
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
    const pending = new HistoryHttpRepository().fetchHistory(['light.a'], 1, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
