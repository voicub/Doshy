import { describe, expect, it, vi } from 'vitest';
import { lruCache } from '@/core/utils/lru-cache.utils';

describe('lruCache', () => {
  it('drops the oldest key when full and reports it', () => {
    const evicted = vi.fn();
    const c = lruCache<string, number>(2, evicted);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    expect(c.get('a')).toBeUndefined();
    expect(c.size).toBe(2);
    expect(evicted).toHaveBeenCalledWith(1, 'a');
  });

  it('a read makes a key the newest', () => {
    const c = lruCache<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    expect(c.get('a')).toBe(1);
    c.set('c', 3);
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBe(1);
  });

  it('reports a replaced value but not the same value set again, and every entry on clear', () => {
    const evicted = vi.fn();
    const c = lruCache<string, number>(3, evicted);
    c.set('a', 1);
    c.set('a', 1);
    expect(evicted).not.toHaveBeenCalled();
    c.set('a', 2);
    expect(evicted).toHaveBeenCalledWith(1, 'a');
    c.set('b', 3);
    evicted.mockClear();
    c.clear();
    expect(evicted).toHaveBeenCalledTimes(2);
    expect(c.size).toBe(0);
  });
});
