import { describe, expect, it } from 'vitest';
import { TOUCH_HIT, hitOf } from '@/features/plan-editor/domain/hit.utils';

describe('hitOf', () => {
  it('keeps the drawn size with a mouse', () => {
    expect(hitOf(0.1, 0.01, 1)).toBe(0.1);
  });

  it('grows a thin shape to 44 css px on a touchscreen', () => {
    expect(hitOf(0.1, 0.01, 2)).toBeCloseTo(TOUCH_HIT * 0.01);
  });

  it('never shrinks a shape that is already bigger than a finger', () => {
    expect(hitOf(2, 0.01, 2)).toBe(2);
  });
});
