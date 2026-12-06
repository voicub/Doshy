import { describe, expect, it } from 'vitest';
import { rovingTarget } from '@/core/utils/roving.utils';

describe('rovingTarget', () => {
  it('moves one button with the arrows and wraps at both ends', () => {
    expect(rovingTarget('ArrowRight', 0, 4)).toBe(1);
    expect(rovingTarget('ArrowRight', 3, 4)).toBe(0);
    expect(rovingTarget('ArrowLeft', 0, 4)).toBe(3);
    expect(rovingTarget('ArrowDown', 1, 4)).toBe(2);
    expect(rovingTarget('ArrowUp', 1, 4)).toBe(0);
  });

  it('jumps with Home and End', () => {
    expect(rovingTarget('Home', 2, 5)).toBe(0);
    expect(rovingTarget('End', 2, 5)).toBe(4);
  });

  it('ignores other keys, an empty toolbar and a button that is not in it', () => {
    expect(rovingTarget('Tab', 1, 4)).toBe(-1);
    expect(rovingTarget('Enter', 1, 4)).toBe(-1);
    expect(rovingTarget('ArrowRight', 0, 0)).toBe(-1);
    expect(rovingTarget('ArrowRight', -1, 4)).toBe(-1);
    expect(rovingTarget('ArrowRight', 4, 4)).toBe(-1);
  });

  it('a single button stays put', () => {
    expect(rovingTarget('ArrowRight', 0, 1)).toBe(0);
  });
});
