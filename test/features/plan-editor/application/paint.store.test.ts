import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_BRUSH } from '@/features/polyhaven/domain/materials.utils';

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
  const { usePaint } = await import('@/features/plan-editor/application/paint.store');
  return { data, usePaint, get: () => usePaint.getState() };
}

describe('paint bucket state', () => {
  it('starts with the default brush and no recent colours', async () => {
    const { get } = await load();
    expect(get().brush).toEqual(DEFAULT_BRUSH);
    expect(get().recent).toEqual([]);
  });

  it('merges a brush change over the current brush', async () => {
    const { get } = await load();
    get().setBrush({ roomWalls: true });
    get().setBrush({ color: '#112233' });
    expect(get().brush).toMatchObject({ roomWalls: true, color: '#112233' });
  });

  it('remembers colours newest first without duplicates', async () => {
    const { get } = await load();
    get().remember('#112233');
    get().remember('#445566');
    get().remember('#112233');
    expect(get().recent).toEqual(['#112233', '#445566']);
  });

  it('ignores no colour and an invalid colour', async () => {
    const { get } = await load();
    get().remember(null);
    get().remember('not a colour');
    expect(get().recent).toEqual([]);
  });

  it('leaves the list object alone when the colour is already first', async () => {
    const { get } = await load();
    get().remember('#112233');
    const before = get().recent;
    get().remember('#112233');
    expect(get().recent).toBe(before);
  });

  it('saves the recent colours only, never the brush', async () => {
    const { get, data } = await load();
    get().setBrush({ color: '#ff0000' });
    get().remember('#ff0000');
    const saved = JSON.parse(data.get('housey-paint')!);
    expect(saved.state).toEqual({ recent: ['#ff0000'] });
  });

  it('restores the saved recent colours with the default brush', async () => {
    const { get } = await load({
      'housey-paint': JSON.stringify({ state: { recent: ['#abcdef'] }, version: 0 }),
    });
    expect(get().recent).toEqual(['#abcdef']);
    expect(get().brush).toEqual(DEFAULT_BRUSH);
  });
});
