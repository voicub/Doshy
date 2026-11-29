import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HOME_HEADER } from '@/core/services/home-assistant/ha.types';
import { HaStatesHttpRepository } from '@/features/devices/data/ha-states.http.repository';
import { REPLAY_OFF, setReplaying } from '@/features/replay/domain/replay-gate.utils';

const list = [{ entity_id: 'light.a', state: 'on', attributes: {} }];
const realFetch = globalThis.fetch;

type Sent = { url: string; init: RequestInit | undefined };
function stubFetch(answer: () => Response): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), init });
    return answer();
  }) as typeof fetch;
  return sent;
}

let scope: FakeHomeScope;
beforeEach(() => {
  scope = new FakeHomeScope(null);
  bindHomeScope(scope);
});
afterEach(() => {
  setReplaying(false);
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('HaStatesHttpRepository.fetchStates', () => {
  it('sends the last ETag back and reuses the same list on a 304', async () => {
    const seen: (string | null)[] = [];
    const fake: typeof fetch = async (_url, init) => {
      const sent = new Headers(init?.headers).get('if-none-match');
      seen.push(sent);
      return sent === '"v1"'
        ? new Response(null, { status: 304 })
        : Response.json(list, { headers: { etag: '"v1"' } });
    };
    const repo = new HaStatesHttpRepository();
    const first = await repo.fetchStates(fake);
    const second = await repo.fetchStates(fake);
    expect(seen).toEqual([null, '"v1"']);
    expect(second).toBe(first);
  });

  it("reports the server's message when Home Assistant fails", async () => {
    const down: typeof fetch = async () =>
      Response.json({ error: 'Home Assistant HTTP 502' }, { status: 502 });
    await expect(new HaStatesHttpRepository().fetchStates(down)).rejects.toThrow(
      'Home Assistant HTTP 502',
    );
  });

  it('gives up on a server that never answers', async () => {
    const hung: typeof fetch = (_url, init) => {
      const never = Promise.withResolvers<Response>();
      init?.signal?.addEventListener('abort', () => never.reject(init.signal?.reason));
      return never.promise;
    };
    await expect(new HaStatesHttpRepository().fetchStates(hung, 20)).rejects.toThrow();
  });

  it("never offers one home's validator to another home", async () => {
    const seen: (string | null)[] = [];
    const heads: (string | null)[] = [];
    const fake: typeof fetch = async (_url, init) => {
      const h = new Headers(init?.headers);
      seen.push(h.get('if-none-match'));
      heads.push(h.get(HOME_HEADER));
      return Response.json(list, { headers: { etag: '"v1"' } });
    };
    const repo = new HaStatesHttpRepository();
    await repo.fetchStates(fake);
    scope.switchTo('cabin');
    await repo.fetchStates(fake);
    expect(seen).toEqual([null, null]);
    expect(heads).toEqual([null, 'cabin']);
    scope.switchTo(null);
    await repo.fetchStates(fake);
    expect(seen[2]).toBeNull();
  });
});

describe('HaStatesHttpRepository writes', () => {
  it('does nothing on the network while replaying and works again when live', async () => {
    const sent = stubFetch(() => Response.json({}));
    const repo = new HaStatesHttpRepository();
    setReplaying(true);
    await expect(repo.toggleEntity('light.a')).rejects.toMatchObject({ message: REPLAY_OFF });
    await expect(
      repo.callService({ domain: 'light', service: 'turn_on', entity_id: 'light.a' }),
    ).rejects.toMatchObject({ message: REPLAY_OFF });
    expect(sent).toEqual([]);
    setReplaying(false);
    await repo.toggleEntity('light.a');
    await repo.callService({ domain: 'light', service: 'turn_on' });
    expect(sent).toHaveLength(2);
  });

  it('posts the toggle and the service call with the home header', async () => {
    scope.switchTo('cabin');
    const sent = stubFetch(() => Response.json({}));
    const repo = new HaStatesHttpRepository();
    await repo.toggleEntity('light.a');
    const call = { domain: 'light', service: 'turn_on', entity_id: 'light.a', data: { brightness: 9 } };
    await repo.callService(call);
    expect(sent.map((s) => s.url)).toEqual(['/api/ha/toggle', '/api/ha/service']);
    expect(sent.every((s) => s.init?.method === 'POST')).toBe(true);
    expect(JSON.parse(String(sent[0].init?.body))).toEqual({ entity_id: 'light.a' });
    expect(JSON.parse(String(sent[1].init?.body))).toEqual(call);
    for (const s of sent) {
      const h = new Headers(s.init?.headers);
      expect(h.get(HOME_HEADER)).toBe('cabin');
      expect(h.get('content-type')).toBe('application/json');
    }
  });

  it("rejects with the server's sentence, else with the HTTP status", async () => {
    const repo = new HaStatesHttpRepository();
    stubFetch(() => Response.json({ error: 'Entity is read only' }, { status: 403 }));
    await expect(repo.toggleEntity('sensor.a')).rejects.toThrow('Entity is read only');
    stubFetch(() => new Response('boom', { status: 500 }));
    await expect(repo.callService({ domain: 'light', service: 'x' })).rejects.toThrow('HTTP 500');
  });
});
