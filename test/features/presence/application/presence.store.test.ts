import { describe, expect, it, vi } from 'vitest';

/** The database backed storage replaced by a map, with the same `bind` the real one has. */
function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: () => undefined,
    }),
  }));
  return data;
}

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const data = stubStorage(initial);
  const { usePresence } = await import('@/features/presence/application/presence.store');
  return { data, usePresence };
}

describe('usePresence', () => {
  it('starts with everybody shown and no tracker', async () => {
    const { usePresence } = await load();
    expect(usePresence.getState()).toMatchObject({ show: true, people: {}, trackers: [] });
  });

  it('patching one person keeps the other people and the earlier fields', async () => {
    const { usePresence } = await load();
    const { patch } = usePresence.getState();
    patch('person.anna', { color: '#f97316' });
    patch('person.ben', { where: 'hidden' });
    patch('person.anna', { letter: 'A' });
    expect(usePresence.getState().people).toEqual({
      'person.anna': { enabled: true, where: 'auto', color: '#f97316', letter: 'A' },
      'person.ben': { enabled: true, where: 'hidden' },
    });
  });

  it('a field set to undefined goes back to its default', async () => {
    const { usePresence } = await load();
    const { patch } = usePresence.getState();
    patch('person.anna', { letter: 'Z' });
    patch('person.anna', { letter: undefined });
    expect(usePresence.getState().people['person.anna'].letter).toBeUndefined();
  });

  it('adds only device trackers, once', async () => {
    const { usePresence } = await load();
    const { addTracker } = usePresence.getState();
    addTracker('device_tracker.phone');
    addTracker('device_tracker.phone');
    addTracker('sensor.not_a_tracker');
    expect(usePresence.getState().trackers).toEqual(['device_tracker.phone']);
  });

  it('removing a tracker forgets its choices too', async () => {
    const { usePresence } = await load();
    const { addTracker, patch, removeTracker } = usePresence.getState();
    addTracker('device_tracker.phone');
    patch('device_tracker.phone', { color: '#f97316' });
    patch('person.anna', { letter: 'A' });
    removeTracker('device_tracker.phone');
    expect(usePresence.getState().trackers).toEqual([]);
    expect(Object.keys(usePresence.getState().people)).toEqual(['person.anna']);
  });

  it('replace puts every setting back, repairing what is not valid', async () => {
    const { usePresence } = await load();
    usePresence.getState().setShow(false);
    usePresence.getState().replace({
      show: true,
      people: { 'person.anna': { enabled: false, where: 'fixed', room: ' Kitchen ' } },
      trackers: ['device_tracker.phone', 'sensor.nope'],
    });
    expect(usePresence.getState()).toMatchObject({
      show: true,
      people: { 'person.anna': { enabled: false, where: 'fixed', room: 'Kitchen' } },
      trackers: ['device_tracker.phone'],
    });
  });

  it('saves only the data, under the name and version saved plans already use', async () => {
    const { data, usePresence } = await load();
    usePresence.getState().setShow(false);
    const saved = JSON.parse(data.get('housey-presence') ?? '{}');
    expect(saved.version).toBe(1);
    expect(saved.state).toEqual({ show: false, people: {}, trackers: [] });
  });

  it('restores a saved setting and falls back to the defaults for junk', async () => {
    const kept = await load({
      'housey-presence': JSON.stringify({
        state: { show: false, people: { 'person.anna': { where: 'hidden' } } },
        version: 1,
      }),
    });
    expect(kept.usePresence.getState()).toMatchObject({
      show: false,
      people: { 'person.anna': { enabled: true, where: 'hidden' } },
    });
    const junk = await load({
      'housey-presence': JSON.stringify({ state: 'nonsense', version: 1 }),
    });
    expect(junk.usePresence.getState()).toMatchObject({ show: true, people: {}, trackers: [] });
  });
});
