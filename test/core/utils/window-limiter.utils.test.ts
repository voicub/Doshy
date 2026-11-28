import { describe, expect, it } from 'vitest';
import { windowLimiter } from '@/core/utils/window-limiter.utils';

describe('windowLimiter', () => {
  it('allows `max` per window and starts again after it', () => {
    const hit = windowLimiter(3, 1000);
    expect([0, 1, 2, 3, 4].map((t) => hit(t))).toEqual([true, true, true, false, false]);
    expect(hit(1000)).toBe(true);
  });
});
