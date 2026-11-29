import { describe, expect, it, vi } from 'vitest';
import { defaultFit, type PlateFit } from '@/features/cars/domain/plate-fit.utils';

const moved: PlateFit = { ...defaultFit, dx: 0.05, tilt: 3 };

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const bound: (() => void)[] = [];
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void bound.push(fn),
    }),
  }));
  return { data, rehydrate: () => bound.forEach((fn) => fn()) };
}

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const storage = stubStorage(initial);
  const { usePlateFits } = await import('@/features/cars/application/plate-fit.store');
  return { storage, usePlateFits };
}

describe('usePlateFits', () => {
  it('remembers where the plate goes on every car of a model and forgets it again', async () => {
    const { usePlateFits } = await load();
    const fit = moved;

    usePlateFits.getState().remember('model-a', { front: fit });
    expect(usePlateFits.getState().fits['model-a']).toEqual({ front: fit });

    usePlateFits.getState().forget('model-a');
    expect(usePlateFits.getState().fits).toEqual({});
  });

  it('keeps one model apart from another', async () => {
    const { usePlateFits } = await load();
    usePlateFits.getState().remember('a', { front: moved });
    usePlateFits.getState().remember('b', { rear: moved });

    usePlateFits.getState().forget('a');

    expect(Object.keys(usePlateFits.getState().fits)).toEqual(['b']);
  });

  it('survives a reload and drops stored fits that are not valid', async () => {
    const first = await load();
    first.usePlateFits.getState().remember('model-a', { rear: moved });
    const stored = JSON.parse(first.storage.data.get('housey-plate-fits') ?? '{}');
    stored.state.fits['bad'] = { front: 'nonsense' };

    const second = await load({ 'housey-plate-fits': JSON.stringify(stored) });
    second.storage.rehydrate();
    await new Promise((r) => setTimeout(r, 0));

    expect(Object.keys(second.usePlateFits.getState().fits)).toEqual(['model-a']);
  });
});
