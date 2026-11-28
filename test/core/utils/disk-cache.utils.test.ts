import { describe, expect, it } from 'vitest';
import { evictionPlan } from '@/core/utils/disk-cache.utils';

describe('evictionPlan', () => {
  const files = [
    { path: 'new', size: 40, mtimeMs: 300 },
    { path: 'old', size: 40, mtimeMs: 100 },
    { path: 'mid', size: 40, mtimeMs: 200 },
  ];

  it('evicts nothing while everything fits', () => {
    expect(evictionPlan(files, 10, 200)).toEqual([]);
  });

  it('evicts the oldest files first, only as many as needed', () => {
    expect(evictionPlan(files, 10, 125)).toEqual(['old']);
    expect(evictionPlan(files, 50, 100)).toEqual(['old', 'mid']);
  });

  it('may evict everything for a huge newcomer', () => {
    expect(evictionPlan(files, 500, 100)).toEqual(['old', 'mid', 'new']);
  });
});
