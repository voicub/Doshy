import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { ScenesHttpRepository } from '@/features/scenes/data/scenes.http.repository';
import { REPLAY_OFF, setReplaying } from '@/features/replay/domain/replay-gate.utils';
import { BATCH_MAX, type SceneAction } from '@/features/scenes/domain/scenes.utils';

const realFetch = globalThis.fetch;
type Sent = { url: string; body: { actions: SceneAction[] } };

/** Stubs the browser fetch: every request is recorded and answered by `answer`. */
function stubFetch(answer: (n: number, actions: SceneAction[]) => Response): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    sent.push({ url: String(url), body });
    return answer(sent.length, body.actions);
  }) as typeof fetch;
  return sent;
}

const action = (n: number): SceneAction => ({ domain: 'light', service: 'turn_off', entity_id: `light.l${n}` });
const many = (n: number) => Array.from({ length: n }, (_, i) => action(i));
const allOk = (_n: number, actions: SceneAction[]) => Response.json({ ok: true, results: actions.map(() => ({ ok: true })) });

beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
afterEach(() => {
  setReplaying(false);
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('ScenesHttpRepository.postScene', () => {
  it('sends 85 actions as batches of 40, 40 and 5 in order, one result per action', async () => {
    const sent = stubFetch(allOk);
    const results = await new ScenesHttpRepository().postScene(many(85));
    expect(sent.map((s) => s.body.actions.length)).toEqual([BATCH_MAX, BATCH_MAX, 5]);
    expect(sent.every((s) => s.url.endsWith('/api/ha/scene'))).toBe(true);
    expect(sent[2].body.actions[0].entity_id).toBe('light.l80');
    expect(results).toHaveLength(85);
  });

  it('sends nothing for an empty scene', async () => {
    const sent = stubFetch(allOk);
    await expect(new ScenesHttpRepository().postScene([])).resolves.toEqual([]);
    expect(sent).toHaveLength(0);
  });

  it('keeps each failure where it happened and words a missing reason', async () => {
    stubFetch(() => Response.json({ ok: false, results: [{ ok: true }, { ok: false, error: 'Home Assistant refused it (HTTP 500)' }, { ok: false }, 7] }));
    await expect(new ScenesHttpRepository().postScene(many(4))).resolves.toEqual([
      { ok: true },
      { ok: false, error: 'Home Assistant refused it (HTTP 500)' },
      { ok: false, error: 'Home Assistant did not answer' },
      { ok: false, error: 'Home Assistant did not answer' },
    ]);
  });

  it("throws the server's sentence when a batch is refused, and stops there", async () => {
    const sent = stubFetch((n) => (n === 1 ? Response.json({ error: 'Action 1: nope' }, { status: 400 }) : Response.json({ results: [] })));
    await expect(new ScenesHttpRepository().postScene(many(85))).rejects.toThrow('Action 1: nope');
    expect(sent).toHaveLength(1);
  });

  it('falls back to a generic sentence when the reply carries none', async () => {
    stubFetch(() => new Response('<html>', { status: 502 }));
    await expect(new ScenesHttpRepository().postScene(many(1))).rejects.toThrow('The dashboard server answered 502.');
  });

  it('never reaches the server while a replay shows', async () => {
    const sent = stubFetch(allOk);
    setReplaying(true);
    await expect(new ScenesHttpRepository().postScene(many(1))).rejects.toThrow(REPLAY_OFF);
    expect(sent).toHaveLength(0);
  });
});
