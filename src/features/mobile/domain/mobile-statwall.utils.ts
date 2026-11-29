/** Longest reading that still fits a cell at full size; longer ones shrink in proportion. */
export const FIT_CHARS = 5;
/** The smallest a long reading may shrink to (share of full size), so it stays readable. */
export const FIT_MIN = 0.46;

/** How much to scale a big number so `text` fits its cell: 1 for short ones, down to FIT_MIN for very long ones. */
export function fitScale(text: string): number {
  const n = text.trim().length;
  if (n <= FIT_CHARS) return 1;
  return Math.max(FIT_MIN, FIT_CHARS / n);
}
