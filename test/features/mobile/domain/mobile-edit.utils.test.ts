import { describe, expect, it } from 'vitest';
import {
  autoScrollSpeed,
  dropIndex,
  flipDelta,
  keyAction,
  keyTarget,
  snapWidth,
  spanFromDrag,
  storedSize,
  stepWidth,
  widthsOf,
  type EditRect,
} from '@/features/mobile/domain/mobile-edit.utils';

const box = (left: number, top: number, width = 100, height = 80): EditRect => ({
  left,
  top,
  width,
  height,
});
/** two columns, three rows: indexes 0 1 / 2 3 / 4 5 */
const grid = [box(0, 0), box(110, 0), box(0, 90), box(110, 90), box(0, 180), box(110, 180)];

describe('dropIndex', () => {
  it('is 0 without rectangles', () => {
    expect(dropIndex([], 10, 10, 0)).toBe(0);
  });
  it('keeps the slot while the pointer is inside it', () => {
    expect(dropIndex(grid, 130, 100, 3)).toBe(3);
  });
  it('picks the nearest centre inside the pointer row', () => {
    expect(dropIndex(grid, 20, 30, 5)).toBe(0);
    expect(dropIndex(grid, 160, 120, 0)).toBe(3);
    expect(dropIndex(grid, 20, 200, 0)).toBe(4);
  });
  it('prefers the row over a nearer centre in another row', () => {
    expect(dropIndex(grid, 108, 176, 0)).toBe(5);
  });
  it('clamps a pointer outside the grid to the nearest row and card', () => {
    expect(dropIndex(grid, -500, -500, 3)).toBe(0);
    expect(dropIndex(grid, 900, 900, 0)).toBe(5);
  });
  it('treats a wide card as one row of its own', () => {
    const rects = [box(0, 0, 210), box(0, 90), box(110, 90)];
    expect(dropIndex(rects, 150, 100, 0)).toBe(2);
    expect(dropIndex(rects, 150, 20, 2)).toBe(0);
  });
  it('tolerates a from outside the list', () => {
    expect(dropIndex(grid, 20, 30, 99)).toBe(0);
  });
});

describe('spanFromDrag', () => {
  it('rounds to the nearest column count', () => {
    expect(spanFromDrag(0, 100, 10, 100, 4)).toBe(1);
    expect(spanFromDrag(0, 100, 10, 215, 4)).toBe(2);
    expect(spanFromDrag(0, 100, 10, 330, 4)).toBe(3);
    expect(spanFromDrag(0, 100, 10, 440, 4)).toBe(4);
  });
  it('clamps to 1..columns', () => {
    expect(spanFromDrag(0, 100, 10, -300, 4)).toBe(1);
    expect(spanFromDrag(0, 100, 10, 5000, 3)).toBe(3);
  });
  it('uses the card left edge', () => {
    expect(spanFromDrag(110, 100, 10, 330, 4)).toBe(2);
  });
  it('answers 1 for a degenerate grid', () => {
    expect(spanFromDrag(0, 0, 0, 500, 4)).toBe(1);
    expect(spanFromDrag(0, 100, 10, 500, 0)).toBe(1);
  });
});

describe('keyAction', () => {
  it('maps the arrows to a move', () => {
    expect(keyAction('ArrowLeft')).toEqual({ do: 'move', by: -1, edge: false });
    expect(keyAction('ArrowUp')).toEqual({ do: 'move', by: -1, edge: false });
    expect(keyAction('ArrowRight')).toEqual({ do: 'move', by: 1, edge: false });
    expect(keyAction('ArrowDown', true)).toEqual({ do: 'move', by: 1, edge: true });
  });
  it('maps plus and minus to a resize', () => {
    for (const k of ['+', '=']) expect(keyAction(k)).toEqual({ do: 'resize', by: 1 });
    for (const k of ['-', '_']) expect(keyAction(k)).toEqual({ do: 'resize', by: -1 });
  });
  it('maps delete, backspace and enter', () => {
    expect(keyAction('Delete')).toEqual({ do: 'remove' });
    expect(keyAction('Backspace')).toEqual({ do: 'remove' });
    expect(keyAction('Enter')).toEqual({ do: 'settings' });
  });
  it('ignores other keys', () => {
    expect(keyAction('a')).toBeNull();
    expect(keyAction('Tab')).toBeNull();
    expect(keyAction('')).toBeNull();
  });
});

describe('keyTarget', () => {
  it('steps one place and stays in range', () => {
    expect(keyTarget(2, 5, -1, false)).toBe(1);
    expect(keyTarget(0, 5, -1, false)).toBe(0);
    expect(keyTarget(4, 5, 1, false)).toBe(4);
  });
  it('jumps to the ends with edge', () => {
    expect(keyTarget(2, 5, -1, true)).toBe(0);
    expect(keyTarget(2, 5, 1, true)).toBe(4);
  });
  it('survives an empty list', () => {
    expect(keyTarget(0, 0, 1, false)).toBe(0);
    expect(keyTarget(0, 0, 1, true)).toBe(0);
  });
});

describe('widths', () => {
  it('folds sizes wider than the grid into one full width', () => {
    expect(widthsOf([1, 2, 4], 2)).toEqual([1, 2]);
    expect(widthsOf([2], 4)).toEqual([2]);
  });
  it('snaps to the nearest allowed width', () => {
    expect(snapWidth([1, 2, 4], 3)).toBe(2);
    expect(snapWidth([1, 4], 3)).toBe(4);
    expect(snapWidth([], 3)).toBe(1);
  });
  it('steps to the next allowed width and stops at the ends', () => {
    expect(stepWidth([4, 1, 2], 2, 1)).toBe(4);
    expect(stepWidth([1, 2, 4], 2, -1)).toBe(1);
    expect(stepWidth([1, 2, 4], 4, 1)).toBe(4);
    expect(stepWidth([1, 2, 4], 1, -1)).toBe(1);
    expect(stepWidth([], 2, 1)).toBe(2);
  });
});

describe('storedSize', () => {
  it('keeps a plain width as it is', () => {
    expect(storedSize([1, 2, 4], 2, 4)).toBe(2);
  });
  it('stores the widest size for the full width', () => {
    expect(storedSize([1, 2, 4], 2, 2)).toBe(4);
    expect(storedSize([1, 2], 2, 2)).toBe(2);
    expect(storedSize([], 3, 3)).toBe(3);
  });
});

describe('flipDelta', () => {
  it('is how far the box has to be moved back', () => {
    expect(flipDelta(box(10, 20), box(110, 20))).toEqual({ x: -100, y: 0 });
    expect(flipDelta(box(110, 90), box(0, 0))).toEqual({ x: 110, y: 90 });
  });
  it('is null when the box did not move', () => {
    expect(flipDelta(box(10, 20), box(10, 20))).toBeNull();
    expect(flipDelta(box(10, 20), box(10.3, 20.2))).toBeNull();
  });
});

describe('autoScrollSpeed', () => {
  it('is 0 in the middle', () => {
    expect(autoScrollSpeed(300, 0, 600)).toBe(0);
    expect(autoScrollSpeed(72, 0, 600)).toBe(0);
  });
  it('is negative near the top and positive near the bottom', () => {
    expect(autoScrollSpeed(36, 0, 600)).toBeCloseTo(-7);
    expect(autoScrollSpeed(564, 0, 600)).toBeCloseTo(7);
  });
  it('tops out at max, also outside the scroller', () => {
    expect(autoScrollSpeed(-50, 0, 600)).toBe(-14);
    expect(autoScrollSpeed(900, 0, 600)).toBe(14);
    expect(autoScrollSpeed(0, 0, 600, 72, 5)).toBe(-5);
  });
  it('shrinks the zones of a small scroller and survives an empty one', () => {
    expect(autoScrollSpeed(50, 0, 100)).toBe(0);
    expect(autoScrollSpeed(0, 10, 10)).toBe(0);
  });
});
