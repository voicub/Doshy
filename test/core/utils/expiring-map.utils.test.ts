import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expiringMap } from '@/core/utils/expiring-map.utils';

describe('expiringMap', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('forgets an entry ttl after it was last stored or read, and then holds no timer', () => {
    const m = expiringMap<string>(4, 10_000);
    m.set('a', 'x');
    vi.advanceTimersByTime(9_000);
    expect(m.get('a')).toBe('x'); // a read keeps it
    vi.advanceTimersByTime(9_000);
    expect(m.get('a')).toBe('x');
    vi.advanceTimersByTime(12_000); // the sweep that runs at 30 s finds it 12 s old
    expect(m.size).toBe(0); // dropped by the sweep, without anyone asking
    expect(m.get('a')).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('holds at most maxEntries and drops the least recently used first', () => {
    const m = expiringMap<number>(3, 60_000);
    m.set('a', 1);
    m.set('b', 2);
    m.set('c', 3);
    m.get('a'); // a is now the most recently used
    m.set('d', 4);
    expect(m.size).toBe(3);
    expect(m.get('b')).toBeUndefined();
    expect([m.get('a'), m.get('c'), m.get('d')]).toEqual([1, 3, 4]);
  });

  it('replaces a key without growing and refreshes its age', () => {
    const m = expiringMap<number>(2, 10_000);
    m.set('a', 1);
    vi.advanceTimersByTime(8_000);
    m.set('a', 2);
    vi.advanceTimersByTime(8_000);
    expect(m.get('a')).toBe(2);
    expect(m.size).toBe(1);
  });

  it('answers undefined for an expired entry even before the sweep ran (an injected clock)', () => {
    let t = 0;
    const m = expiringMap<number>(2, 1000, () => t);
    m.set('a', 1);
    t = 1000;
    expect(m.get('a')).toBeUndefined();
    expect(m.size).toBe(0);
  });

  it('delete and clear', () => {
    const m = expiringMap<number>(4, 1000);
    m.set('a', 1);
    m.set('b', 2);
    m.delete('a');
    expect(m.size).toBe(1);
    m.clear();
    expect(m.size).toBe(0);
  });
});
