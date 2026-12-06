/** Elements a Tab key can land on inside a dialog. */
export const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Where a Tab (or Shift+Tab) press goes inside a dialog of `count` stops when focus is on stop `at` (-1 = outside the dialog): the next stop, wrapping at both ends;
 * null when the browser may move focus by itself (a stop in the middle). Pure.
 */
export function trapTarget(count: number, at: number, back: boolean): number | null {
  if (count === 0) return null;
  if (at < 0) return back ? count - 1 : 0;
  if (back && at === 0) return count - 1;
  if (!back && at === count - 1) return 0;
  return null;
}
