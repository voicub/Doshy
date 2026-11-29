import { afterEach, describe, expect, it, vi } from 'vitest';
import { hudInset } from '@/features/scene3d/presentation/hud-inset.utils';

type Box = { left: number; right: number; top: number; bottom: number };
const el = (b: Box) => ({
  getBoundingClientRect: () => ({ ...b, width: b.right - b.left, height: b.bottom - b.top }),
});

/** A page with the HUD panels the selectors name and the wall display attribute. */
function page(panels: Record<string, Box[]>, wall = false) {
  vi.stubGlobal('document', {
    documentElement: { hasAttribute: (a: string) => wall && a === 'data-wall' },
    querySelectorAll: (selector: string) => (panels[selector] ?? []).map(el),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('hudInset', () => {
  it('is empty on a page with no panels', () => {
    page({});
    expect(hudInset(1200, 800)).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
  });

  it('is only the caption strip on the wall display', () => {
    page({ '.rd-dock': [{ left: 900, right: 1200, top: 0, bottom: 800 }] }, true);
    expect(hudInset(1200, 800)).toEqual({ left: 0, right: 0, top: 0, bottom: 72 });
  });

  it('counts the device list as a column at the right on a wide screen and a sheet over the bottom on a narrow one', () => {
    page({ '.rd-dock': [{ left: 900, right: 1200, top: 0, bottom: 800 }] });
    expect(hudInset(1200, 800).right).toBe(300);
    page({ '.rd-dock': [{ left: 0, right: 390, top: 500, bottom: 844 }] });
    expect(hudInset(390, 844)).toMatchObject({ right: 0, bottom: 344 });
  });

  it('counts the room strip as a column down the left edge or a row over the bottom', () => {
    page({ '.rail': [{ left: 0, right: 200, top: 0, bottom: 800 }] });
    expect(hudInset(1200, 800).left).toBe(200);
    page({ '.rail': [{ left: 0, right: 390, top: 780, bottom: 844 }] });
    expect(hudInset(390, 844).bottom).toBe(64);
  });

  it('counts the room bar and the mode bar at the top and the bottom', () => {
    page({
      '.room-bar, .cstrip': [{ left: 0, right: 1200, top: 0, bottom: 56 }],
      '.cdock, .dock': [{ left: 300, right: 900, top: 740, bottom: 800 }],
    });
    expect(hudInset(1200, 800)).toMatchObject({ top: 56, bottom: 60 });
  });

  it('takes the deepest of several panels on one edge', () => {
    page({
      '.cdock, .dock': [
        { left: 0, right: 400, top: 760, bottom: 800 },
        { left: 400, right: 800, top: 700, bottom: 800 },
      ],
    });
    expect(hudInset(1200, 800).bottom).toBe(100);
  });

  it('ignores a panel that is not on screen in this layout', () => {
    page({ '.rail': [{ left: 0, right: 0, top: 0, bottom: 0 }] });
    expect(hudInset(1200, 800).left).toBe(0);
  });

  it('never lets the HUD cover more than 60 percent of an axis', () => {
    page({
      '.rail': [{ left: 0, right: 400, top: 0, bottom: 800 }],
      '.rd-dock': [{ left: 400, right: 800, top: 0, bottom: 800 }],
    });
    const inset = hudInset(800, 800);
    expect(inset.left + inset.right).toBeCloseTo(480, 6);
    expect(inset.left / inset.right).toBeCloseTo(1, 6); // squeezed in proportion
  });
});
