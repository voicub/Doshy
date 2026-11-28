// Where a hover label goes. Pure; the node test runner loads this file directly.

export type Box = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };

/**
 * The label's top-left corner: centred over `target`, `gap` px above it, or below it when there is no room above; always kept `margin` px inside the screen.
 * A label wider than the screen minus the margins sits at `margin` and overflows on the right (the caller caps its width).
 */
export function placeTip(
  target: Box,
  tip: Size,
  screen: Size,
  gap = 10,
  margin = 8,
): { left: number; top: number } {
  const maxLeft = Math.max(margin, screen.width - margin - tip.width);
  const left = Math.min(Math.max(target.left + (target.width - tip.width) / 2, margin), maxLeft);
  const above = target.top - gap - tip.height;
  const top =
    above >= margin
      ? above
      : Math.min(
          target.top + target.height + gap,
          Math.max(margin, screen.height - margin - tip.height),
        );
  return { left, top };
}
