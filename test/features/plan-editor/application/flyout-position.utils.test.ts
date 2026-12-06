import { describe, expect, it } from 'vitest';
import { flyoutPosition } from '@/features/plan-editor/application/flyout-position.utils';

const screen = { w: 800, h: 480 };
const size = { w: 200, h: 180 };

describe('flyoutPosition', () => {
  it('opens beside a vertical rail, level with its button', () => {
    const at = flyoutPosition({ left: 4, top: 100, right: 68, bottom: 144 }, size, true, screen);
    expect(at).toEqual({ left: 76, top: 100 });
  });

  it('moves up when it would run off the bottom', () => {
    const at = flyoutPosition({ left: 4, top: 400, right: 68, bottom: 444 }, size, true, screen);
    expect(at.top).toBe(480 - 180 - 8);
  });

  it('opens to the left when there is no room on the right', () => {
    const at = flyoutPosition({ left: 700, top: 100, right: 790, bottom: 144 }, size, true, screen);
    expect(at.left).toBe(700 - 8 - 200);
  });

  it('opens above a horizontal strip, its left edge level with the button', () => {
    const at = flyoutPosition({ left: 100, top: 700, right: 160, bottom: 756 }, size, false, {
      w: 390,
      h: 844,
    });
    expect(at).toEqual({ left: 100, top: 700 - 8 - 180 });
  });

  it('stays inside a narrow screen and opens below when there is no room above', () => {
    const at = flyoutPosition({ left: 330, top: 60, right: 390, bottom: 116 }, size, false, {
      w: 390,
      h: 844,
    });
    expect(at.left).toBe(390 - 200 - 8);
    expect(at.top).toBe(116 + 8);
  });

  it('never goes off the top left corner, even when the flyout is bigger than the screen', () => {
    const at = flyoutPosition(
      { left: 0, top: 0, right: 60, bottom: 40 },
      { w: 900, h: 900 },
      true,
      screen,
    );
    expect(at.top).toBeGreaterThanOrEqual(8);
    expect(at.left).toBeGreaterThanOrEqual(8);
  });
});
