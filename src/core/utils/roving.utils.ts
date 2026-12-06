// Which button of a toolbar a key moves to (the WAI-ARIA toolbar pattern). Pure; the hook that moves focus is src/core/hooks/use-roving-toolbar.ts.

/** The index to focus after `key` pressed on button `at` of `count`, or -1 when the key is not a toolbar key. Arrows wrap; Home and End jump. */
export function rovingTarget(key: string, at: number, count: number): number {
  if (count < 1 || at < 0 || at >= count) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (at + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (at - 1 + count) % count;
  return -1;
}
