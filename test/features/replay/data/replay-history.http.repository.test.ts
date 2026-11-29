import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { makeTimeline, makeWire } from '@test/features/replay/domain/timeline.fixture';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import { ReplayHistoryHttpRepository } from '@/features/replay/data/replay-history.http.repository';

const realFetch = globalThis.fetch;

type Sent = { url: string; init: RequestInit | undefined };
function stubFetch(answer: (init?: RequestInit) => Promise<Response> | Response): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), init });
    return answer(init);
  }) as typeof fetch;
  return sent;
}

let scope: FakeHomeScope;
let repo: ReplayHistoryHttpRepository;
beforeEach(() => {
  scope = new FakeHomeScope(null);
  bindHomeScope(scope);
  repo = new ReplayHistoryHttpRepository();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('ReplayHistoryHttpRepository.load', () => {
  it('asks the replay route with the entities and span, uncached, for the home on screen', async () => {
    scope.switchTo('cabin');
    const sent = stubFetch(() => Response.json(makeWire()));
    await repo.load(['a.x', 'b.y'], 24, new AbortController().signal);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('/api/ha/history/replay?entities=a.x%2Cb.y&hours=24');
    expect(sent[0].init?.cache).toBe('no-store');
    expect(new Headers(sent[0].init?.headers).get(HOME_HEADER)).toBe('cabin');
  });

  it('asks for a week when told so', async () => {
    const sent = stubFetch(() => Response.json(makeWire()));
    await repo.load(['light.a'], 168, new AbortController().signal);
    expect(new URL(sent[0].url, 'http://x').searchParams.get('hours')).toBe('168');
  });

  it('returns the answer shaped as a timeline', async () => {
    stubFetch(() => Response.json(makeWire()));
    const timeline = await repo.load(['light.lamp'], 24, new AbortController().signal);
    expect(timeline).toEqual(makeTimeline());
  });

  it("rejects with the server's sentence when it sends one", async () => {
    stubFetch(() => Response.json({ error: 'Home Assistant HTTP 500' }, { status: 502 }));
    await expect(repo.load(['light.a'], 24, new AbortController().signal)).rejects.toThrow(
      'Home Assistant HTTP 500',
    );
  });

  it('rejects with the HTTP status when the body is not JSON', async () => {
    stubFetch(() => new Response('<html>bad gateway</html>', { status: 502 }));
    await expect(repo.load(['light.a'], 24, new AbortController().signal)).rejects.toThrow(
      'HTTP 502',
    );
  });

  it('rejects an answer that is not shaped like a history', async () => {
    stubFetch(() => Response.json({ hello: 'world' }));
    await expect(repo.load(['light.a'], 24, new AbortController().signal)).rejects.toThrow(
      'The history answer was not in the expected shape',
    );
  });

  it('rejects when the given signal is aborted', async () => {
    stubFetch(
      (init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const ctl = new AbortController();
    const pending = repo.load(['light.a'], 24, ctl.signal);
    const assertion = expect(pending).rejects.toBeDefined();
    await Promise.resolve();
    await Promise.resolve();
    ctl.abort(new Error('closed'));
    await assertion;
  });
});
