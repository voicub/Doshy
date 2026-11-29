import { describe, expect, it, vi } from 'vitest';
import { isCoarse } from '@/features/plan-editor/domain/pointer-kind.utils';

describe('isCoarse', () => {
  it('is false without a window (server render)', () => {
    expect(isCoarse()).toBe(false);
  });

  it('asks the browser whether a finger is the main input', () => {
    const matchMedia = vi.fn((q: string) => ({ matches: q === '(pointer: coarse)' }));
    vi.stubGlobal('window', { matchMedia });
    expect(isCoarse()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(pointer: coarse)');
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    expect(isCoarse()).toBe(false);
  });
});
