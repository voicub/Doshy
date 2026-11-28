import { describe, expect, it } from 'vitest';
import {
  CACHED_AT_HEADER,
  STALE_HEADER,
  cachedAtOf,
  isStaleAnswer,
} from '@/core/services/http/stale-answer.utils';

const marked = (at: string) => new Headers({ [STALE_HEADER]: 'stale', [CACHED_AT_HEADER]: at });

describe('stale answers from the offline worker', () => {
  it('reads the stored-at time only on a marked answer', () => {
    expect(isStaleAnswer(marked('1700000000000'))).toBe(true);
    expect(cachedAtOf(marked('1700000000000'))).toBe(1_700_000_000_000);
  });

  it('does not treat a time without the mark as stale', () => {
    const unmarked = new Headers({ [CACHED_AT_HEADER]: '1700000000000' });
    expect(isStaleAnswer(unmarked)).toBe(false);
    expect(cachedAtOf(unmarked)).toBeNull();
  });

  it('ignores a missing or odd timestamp', () => {
    expect(cachedAtOf(marked('soon'))).toBeNull();
    expect(cachedAtOf(marked('0'))).toBeNull();
    expect(cachedAtOf(new Headers({ [STALE_HEADER]: 'stale' }))).toBeNull();
  });

  it('calls an answer without headers live', () => {
    expect(isStaleAnswer(new Headers())).toBe(false);
  });

  it('uses the header names the worker writes', () => {
    expect([STALE_HEADER, CACHED_AT_HEADER]).toEqual(['x-doshy-cache', 'x-doshy-cached-at']);
  });
});
