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
  const { useEditUi } = await import('@/features/plan-editor/application/edit.store');
  return { data, useEditUi };
}

describe('3D edit state', () => {
  it('starts idle: nothing hovered, no ghost, the iso camera, no recent kinds', async () => {
    const { useEditUi } = await load();
    expect(useEditUi.getState()).toMatchObject({
      hover: null,
      gesture: null,
      ghost: null,
      dragKind: null,
      placeRot: 0,
      camera: { preset: 'iso', n: 0 },
      recent: [],
      passThrough: false,
      inspectorOpen: false,
    });
  });

  it('set changes only the given fields', async () => {
    const { useEditUi } = await load();
    useEditUi.getState().set({ dragKind: 'ektorp', placeRot: 90 });
    expect(useEditUi.getState()).toMatchObject({ dragKind: 'ektorp', placeRot: 90, ghost: null });
  });

  it('asking for the same camera preset again re-triggers it', async () => {
    const { useEditUi } = await load();
    useEditUi.getState().setPreset('top');
    useEditUi.getState().setPreset('top');
    expect(useEditUi.getState().camera).toEqual({ preset: 'top', n: 2 });
  });

  describe('recent kinds', () => {
    it('puts the newest first and moves a repeat to the front', async () => {
      const { useEditUi } = await load();
      for (const k of ['a', 'b', 'c', 'a']) useEditUi.getState().remember(k);
      expect(useEditUi.getState().recent).toEqual(['a', 'c', 'b']);
    });

    it('keeps the last eight', async () => {
      const { useEditUi } = await load();
      for (let i = 0; i < 12; i++) useEditUi.getState().remember(`k${i}`);
      expect(useEditUi.getState().recent).toEqual([
        'k11',
        'k10',
        'k9',
        'k8',
        'k7',
        'k6',
        'k5',
        'k4',
      ]);
    });

    it('is the only thing saved, under the name saved settings already use', async () => {
      const { data, useEditUi } = await load();
      useEditUi.getState().set({ dragKind: 'ektorp', clip: null });
      useEditUi.getState().remember('ektorp');
      const saved = JSON.parse(data.get('housey-recent') ?? '{}');
      expect(saved.state).toEqual({ recent: ['ektorp'] });
    });

    it('comes back from storage and ignores nothing else', async () => {
      const { useEditUi } = await load({
        'housey-recent': JSON.stringify({ state: { recent: ['x', 'y'] }, version: 0 }),
      });
      await useEditUi.persist.rehydrate();
      expect(useEditUi.getState().recent).toEqual(['x', 'y']);
    });
  });
});
