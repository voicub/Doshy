import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WALL_DEFAULTS } from '@/features/wall-display/domain/wall.utils';

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  return data;
}

async function load() {
  vi.resetModules(); // a fresh store per test
  return import('@/features/wall-display/application/wall.store');
}

describe('useWall', () => {
  beforeEach(() => stubStorage());

  it('starts with the default settings, switched off', async () => {
    const { useWall } = await load();
    expect(useWall.getState()).toMatchObject(WALL_DEFAULTS);
    expect(useWall.getState().on).toBe(false);
  });

  it('never drops the last slide, so the wall display is never a blank screen', async () => {
    const { useWall } = await load();
    useWall.getState().toggleKind('rooms');
    useWall.getState().toggleKind('clock');
    useWall.getState().toggleKind('house');
    expect(useWall.getState().kinds).toEqual(['overview']);
    useWall.getState().toggleKind('overview');
    expect(useWall.getState().kinds).toEqual(['overview']);
  });

  it('adds a slide back in the fixed order, not at the end', async () => {
    const { useWall } = await load();
    useWall.getState().toggleKind('rooms');
    useWall.getState().toggleKind('sky');
    useWall.getState().toggleKind('rooms');
    expect(useWall.getState().kinds).toEqual(['overview', 'rooms', 'clock', 'house', 'sky']);
  });

  it('keeps the seconds and the start delay inside their limits', async () => {
    const { useWall } = await load();
    useWall.getState().setSecs(1);
    useWall.getState().setStartMin(99999);
    expect(useWall.getState()).toMatchObject({ secs: 5, startMin: 240 });
  });

  it('saves the settings, and only the settings, on this device', async () => {
    const data = stubStorage();
    const { useWall } = await load();
    useWall.getState().setOn(true);
    useWall.getState().setDim(false);
    const saved = JSON.parse(data.get('housey-wall') ?? '{}') as { state: Record<string, unknown> };
    expect(saved.state).toEqual({ ...WALL_DEFAULTS, on: true, dim: false });
    expect(Object.keys(saved.state)).not.toContain('setOn');
  });

  it('restores what was saved and falls back per field when a saved value is damaged', async () => {
    stubStorage({
      'housey-wall': JSON.stringify({
        state: { on: true, secs: 'x', kinds: ['clock'] },
        version: 1,
      }),
    });
    const { useWall } = await load();
    expect(useWall.getState()).toMatchObject({
      on: true,
      secs: WALL_DEFAULTS.secs,
      kinds: ['clock'],
    });
  });
});
