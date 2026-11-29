import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { NOW, series, wire } from '@test/features/anomaly/domain/anomaly.utils.fixture';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import { AnomalyHistoryHttpRepository } from '@/features/anomaly/data/anomaly-history.http.repository';

const realFetch = globalThis.fetch;
const good = wire({ 'sensor.a': series(() => 20) }, {}, NOW);

type Sent = { url: string; init: RequestInit | undefined };
function stubFetch(answer: () => Response | Promise<Response>): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), init });
    return answer();
  }) as typeof fetch;
  return sent;
}

beforeEach(() => bindHomeScope(new FakeHomeScope('abc123def4')));
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('AnomalyHistoryHttpRepository.read', () => {
  it('asks /api/ha/anomalies for the sensors and 21 days, for the home on screen', async () => {
    const sent = stubFetch(() => Response.json(good));
    const out = await new AnomalyHistoryHttpRepository().read(
      ['sensor.a', 'sensor.b'],
      false,
      new AbortController().signal,
    );
    expect(sent).toHaveLength(1);
    const url = new URL(sent[0].url, 'http://doshy.test');
    expect(url.pathname).toBe('/api/ha/anomalies');
    expect(url.searchParams.get('entities')).toBe('sensor.a,sensor.b');
    expect(url.searchParams.get('days')).toBe('21');
    expect(url.searchParams.has('fresh')).toBe(false);
    expect(sent[0].init?.cache).toBe('no-store');
    expect(new Headers(sent[0].init?.headers).get(HOME_HEADER)).toBe('abc123def4');
    expect(out.series['sensor.a'].v).toHaveLength(good.series['sensor.a'].v.length);
  });

  it('adds fresh=1 for Check now', async () => {
    const sent = stubFetch(() => Response.json(good));
    await new AnomalyHistoryHttpRepository().read(['sensor.a'], true, new AbortController().signal);
    expect(new URL(sent[0].url, 'http://doshy.test').searchParams.get('fresh')).toBe('1');
  });

  it("says the server's reason when it refuses", async () => {
    stubFetch(() => Response.json({ error: 'only sensors can be read' }, { status: 400 }));
    await expect(
      new AnomalyHistoryHttpRepository().read(['switch.a'], false, new AbortController().signal),
    ).rejects.toThrow('only sensors can be read');
  });

  it('names the status when the refusal has no reason', async () => {
    stubFetch(() => Response.json({ message: 'x' }, { status: 502 }));
    await expect(
      new AnomalyHistoryHttpRepository().read(['sensor.a'], false, new AbortController().signal),
    ).rejects.toThrow('History answered 502');
  });

  it('rejects an answer that is not a wire', async () => {
    stubFetch(() => Response.json({ hello: 'world' }));
    await expect(
      new AnomalyHistoryHttpRepository().read(['sensor.a'], false, new AbortController().signal),
    ).rejects.toThrow('not in the expected shape');
  });

  it('drops a sensor with a bad series and keeps the rest', async () => {
    stubFetch(() => Response.json({ ...good, series: { ...good.series, 'sensor.bad': { h0: 1, v: [] } } }));
    const out = await new AnomalyHistoryHttpRepository().read(
      ['sensor.a'],
      false,
      new AbortController().signal,
    );
    expect(Object.keys(out.series)).toEqual(['sensor.a']);
  });

  it('gives up when the caller aborts', async () => {
    const controller = new AbortController();
    const called = Promise.withResolvers<void>();
    let passed: AbortSignal | null | undefined;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      passed = init?.signal;
      called.resolve();
      return new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
      );
    }) as typeof fetch;
    const pending = new AnomalyHistoryHttpRepository().read(['sensor.a'], false, controller.signal);
    await called.promise;
    controller.abort(new Error('stopped'));
    await expect(pending).rejects.toThrow('stopped');
    expect(passed?.aborted).toBe(true);
  });
});
