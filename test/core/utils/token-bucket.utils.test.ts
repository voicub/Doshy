import { describe, expect, it } from 'vitest';
import { tokenBucket } from '@/core/utils/token-bucket.utils';

describe('tokenBucket', () => {
  it('allows `perMinute` takes at once, then refuses until it refills', () => {
    let t = 0;
    const take = tokenBucket(3, () => t);

    expect([take(), take(), take(), take()]).toEqual([true, true, true, false]);
    t += 19_000; // 3 per minute is one every 20 s
    expect(take()).toBe(false);
    t += 1_000;
    expect(take()).toBe(true);
  });

  it('never holds more than a full bucket however long it was idle', () => {
    let t = 0;
    const take = tokenBucket(2, () => t);
    t += 10 * 60_000;

    expect([take(), take(), take()]).toEqual([true, true, false]);
  });
});
