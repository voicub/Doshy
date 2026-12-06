import { describe, expect, it } from 'vitest';
import { trapTarget } from '@/core/utils/focus-trap.utils';

describe('trapTarget', () => {
  it('wraps forward from the last stop and back from the first', () => {
    expect(trapTarget(4, 3, false)).toBe(0);
    expect(trapTarget(4, 0, true)).toBe(3);
  });

  it('lets the browser move focus in the middle', () => {
    expect(trapTarget(4, 1, false)).toBeNull();
    expect(trapTarget(4, 2, true)).toBeNull();
  });

  it('pulls focus in when it is outside the dialog', () => {
    expect(trapTarget(3, -1, false)).toBe(0);
    expect(trapTarget(3, -1, true)).toBe(2);
  });

  it('does nothing in a dialog with no stops', () => {
    expect(trapTarget(0, -1, false)).toBeNull();
  });
});
