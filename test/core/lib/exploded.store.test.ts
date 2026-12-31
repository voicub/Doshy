import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The browser's localStorage replaced by a map, installed before the store loads (the store reads it when created). */
async function freshStore(initial: Record<string, string> = {}) {
  vi.resetModules();
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  const mod = await import('@/core/lib/exploded.store');
  return { ...mod, data };
}

describe('the exploded view store', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('starts assembled', async () => {
    const { useExploded } = await freshStore();

    expect(useExploded.getState().amount).toBe(0);
    expect(useExploded.getState().focus).toBeNull();
  });

  it('toggle opens to the last amount and a second toggle closes it', async () => {
    const { useExploded } = await freshStore();

    useExploded.getState().toggle();
    expect(useExploded.getState().amount).toBe(0.6);
    useExploded.getState().setAmount(0.9);
    useExploded.getState().toggle();
    expect(useExploded.getState().amount).toBe(0);
    useExploded.getState().toggle();
    expect(useExploded.getState().amount).toBe(0.9);
  });

  it('clamps the slider and clears the focus when the house is put back together', async () => {
    const { useExploded } = await freshStore();

    useExploded.getState().setAmount(3);
    useExploded.getState().setFocus('L1');
    expect(useExploded.getState().amount).toBe(1);
    expect(useExploded.getState().focus).toBe('L1');
    useExploded.getState().setAmount(0);
    expect(useExploded.getState().focus).toBeNull();
  });

  it('focusing the focused part again shows everything', async () => {
    const { useExploded } = await freshStore();

    useExploded.getState().setFocus('walls');
    useExploded.getState().setFocus('walls');

    expect(useExploded.getState().focus).toBeNull();
  });

  it('a new mode starts without a focus', async () => {
    const { useExploded } = await freshStore();

    useExploded.getState().setFocus('L1');
    useExploded.getState().setMode('layers');

    expect(useExploded.getState().focus).toBeNull();
    expect(useExploded.getState().mode).toBe('layers');
  });

  it('remembers the mode and the last amount on this device, not the open state', async () => {
    const first = await freshStore();
    first.useExploded.getState().setMode('layers');
    first.useExploded.getState().setAmount(0.8);
    first.useExploded.getState().setFocus('walls');
    const saved = JSON.parse(first.data.get('housey-exploded') ?? '{}');

    expect(saved.state).toEqual({ mode: 'layers', last: 0.8 });

    const second = await freshStore({ 'housey-exploded': JSON.stringify(saved) });
    expect(second.useExploded.getState()).toMatchObject({
      mode: 'layers',
      last: 0.8,
      amount: 0,
      focus: null,
    });
  });

  it('ignores a damaged saved value', async () => {
    const { useExploded } = await freshStore({
      'housey-exploded': JSON.stringify({ state: { mode: 5, last: 'x' }, version: 1 }),
    });

    expect(useExploded.getState()).toMatchObject({ mode: 'levels', last: 0.6 });
  });

  it('is active while lifted or still easing back, and explodedNow follows', async () => {
    const { useExploded, explodedNow } = await freshStore();

    expect(explodedNow()).toBe(false);
    useExploded.getState().setAmount(0.5);
    expect(explodedNow()).toBe(true);
    useExploded.getState().setAmount(0);
    useExploded.getState().setShown(true);
    expect(explodedNow()).toBe(true);
    useExploded.getState().setShown(false);
    expect(explodedNow()).toBe(false);
  });
});
