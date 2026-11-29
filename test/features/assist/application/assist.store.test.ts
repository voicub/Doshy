import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ASSIST_DEFAULTS } from '@/features/assist/domain/assist.utils';

const KEY = 'housey-assist';

/** A browser storage on a map; `stored` seeds what an older visit left behind. */
function stubStorage(stored?: unknown) {
  const data = new Map<string, string>();
  if (stored !== undefined)
    data.set(KEY, typeof stored === 'string' ? stored : JSON.stringify(stored));
  // zustand's persist reads window.localStorage
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  });
  return data;
}

async function load() {
  vi.resetModules();
  return (await import('@/features/assist/application/assist.store')).useAssistSettings;
}
const settingsOf = (s: Record<string, unknown>) => ({
  handoff: s.handoff,
  agentId: s.agentId,
  speak: s.speak,
  explained: s.explained,
});

describe('assist settings store', () => {
  beforeEach(() => vi.resetModules());

  it('starts with the defaults: a button first, no speech, the default agent', async () => {
    stubStorage();
    expect(settingsOf({ ...(await load()).getState() })).toEqual(ASSIST_DEFAULTS);
  });

  it('keeps valid stored settings', async () => {
    const saved = { handoff: 'never', agentId: 'conversation.local', speak: true, explained: true };
    stubStorage({ state: saved, version: 0 });
    expect(settingsOf({ ...(await load()).getState() })).toEqual(saved);
  });

  it.each([
    ['junk values', { handoff: 'automatic', agentId: '../bad', speak: 1, explained: 'true' }],
    ['not an object', 'nope'],
    ['null', null],
  ])('falls back to the defaults for stored %s', async (_name, state) => {
    stubStorage({ state, version: 0 });
    expect(settingsOf({ ...(await load()).getState() })).toEqual(ASSIST_DEFAULTS);
  });

  it('survives storage that is not JSON', async () => {
    stubStorage('{{{');
    expect(settingsOf({ ...(await load()).getState() })).toEqual(ASSIST_DEFAULTS);
  });

  it('patches through the same check and saves under the same key', async () => {
    const data = stubStorage();
    const store = await load();
    store.getState().patch({ agentId: 'conversation.local', explained: true });
    store.getState().patch({ handoff: 'sideways' as never, speak: true });
    expect(settingsOf({ ...store.getState() })).toEqual({
      handoff: 'ask',
      agentId: 'conversation.local',
      speak: true,
      explained: true,
    });
    expect(JSON.parse(data.get(KEY) ?? '{}').state).toMatchObject({
      handoff: 'ask',
      agentId: 'conversation.local',
      speak: true,
      explained: true,
    });
  });
});
