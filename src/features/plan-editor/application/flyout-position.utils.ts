// Where a rail flyout opens: beside a vertical rail, above a horizontal strip, always inside the screen. Pure.

export type Box = { left: number; top: number; right: number; bottom: number };

const GAP = 8; // between the button and the flyout
const MARGIN = 8; // between the flyout and the screen edge

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/**
 * The top left corner (screen px) of a flyout of `size` anchored to `button`. `vertical`: the rail runs down the left edge, the flyout opens to its right, its top
 * level with the button (moved up when it would run off the bottom). Otherwise the strip runs along the bottom and the flyout opens above the button, its left edge level
 * with it (moved left when it would run off the right edge); with no room above it opens below.
 */
export function flyoutPosition(
  button: Box,
  size: { w: number; h: number },
  vertical: boolean,
  screen: { w: number; h: number },
): { left: number; top: number } {
  if (vertical) {
    const fitsRight = button.right + GAP + size.w <= screen.w - MARGIN;
    return {
      left: fitsRight ? button.right + GAP : Math.max(MARGIN, button.left - GAP - size.w),
      top: clamp(button.top, MARGIN, screen.h - size.h - MARGIN),
    };
  }
  const above = button.top - GAP - size.h;
  return {
    left: clamp(button.left, MARGIN, screen.w - size.w - MARGIN),
    top: above >= MARGIN ? above : button.bottom + GAP,
  };
}
