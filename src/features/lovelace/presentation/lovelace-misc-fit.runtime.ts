// A card with a fixed height (a sections view cell) clips what does not fit. The cards that scale their main part (a clock face, a greeting, a plan) measure the overflow after a
// paint and draw that part smaller in one step: `[data-fit]` marks the part that scales with the factor.

/** The factor (below `current`, not below `min`) that makes the content of `body` fit its height, or null when it already fits (or has no height to fit). */
export function shrinkToFit(body: HTMLElement, current: number, min: number): number | null {
  const over = body.scrollHeight - body.clientHeight;
  const part = body.querySelector<Element>('[data-fit]');
  if (over <= 2 || body.clientHeight <= 0 || !part || current <= min) return null;
  const h = part.getBoundingClientRect().height;
  if (!(h > 0)) return null;
  return Math.max(min, current * Math.max(0.2, (h - over - 2) / h));
}
