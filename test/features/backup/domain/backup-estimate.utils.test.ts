import { describe, expect, it } from 'vitest';
import { estimateBundle } from '@/features/backup/domain/backup-estimate.utils';

describe('estimate', () => {
  it('adds up each part from sizes and counts a shared file once', () => {
    const e = estimateBundle({
      plans: [{ bytes: 1000, versionBytes: [200, 300], thumb: false }],
      mobile: [{ cards: 3 }],
      preferences: { count: 2, bytes: 50 },
      resources: [
        { kind: 'model', hash: 'a', size: 10_000 },
        { kind: 'model', hash: 'a', size: 10_000 },
        { kind: 'piece', hash: 'b', size: 100 },
      ],
    });
    expect(e.parts.models.count).toBe(2);
    expect(e.parts.models.bytes).toBeGreaterThanOrEqual(10_000);
    expect(e.parts.models.bytes).toBeLessThan(10_000 + 2 * 1000);
    expect(e.parts.plans.bytes).toBeGreaterThanOrEqual(1500);
    expect(e.parts.pictures).toEqual({ count: 0, bytes: 0 });
    expect(e.limit).toBe(1536 * 1024 * 1024);
  });
});
