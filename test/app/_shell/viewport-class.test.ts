import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLayoutChoice } from '@/app/_shell/viewport-class';
import { LAYOUT_KEY } from '@/core/lib/viewport.utils';

const storageWith = (value: string | null) =>
  vi.stubGlobal('localStorage', { getItem: (k: string) => (k === LAYOUT_KEY ? value : null) });

describe('readLayoutChoice', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is auto when nothing is stored', () => {
    storageWith(null);
    expect(readLayoutChoice()).toBe('auto');
  });

  it('returns a stored choice', () => {
    storageWith('compact');
    expect(readLayoutChoice()).toBe('compact');
    storageWith('regular');
    expect(readLayoutChoice()).toBe('regular');
  });

  it('is auto for a value that is not a layout choice', () => {
    storageWith('huge');
    expect(readLayoutChoice()).toBe('auto');
  });

  it('is auto when the storage cannot be read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readLayoutChoice()).toBe('auto');
  });
});
