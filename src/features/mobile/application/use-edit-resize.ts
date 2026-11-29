import { snapWidth, spanFromDrag } from '@/features/mobile/domain/mobile-edit.utils';
import type { EditCard } from './use-edit-cards';

/**
 * Drag the corner handle of a card sideways to change its width: while the pointer is held `onWidth(columns)` is called each time the width the pointer points at
 * (one of the `widths` the card's kind allows) changes. The columns are read from the grid as drawn, so a narrow screen that shows fewer columns still works.
 * Returns how to stop (the release or a cancel also stops it).
 */
export function beginResize(
  card: EditCard,
  widths: readonly number[],
  current: number,
  onWidth: (columns: number) => void,
  onEnd: () => void,
): () => void {
  let last = current;
  const move = (e: PointerEvent) => {
    const tracks = getComputedStyle(card.grid).gridTemplateColumns.split(' ').map(parseFloat);
    const cols = tracks.length;
    const colWidth = tracks[0] ?? 0;
    const gap = parseFloat(getComputedStyle(card.grid).columnGap) || 0;
    const left = card.el.getBoundingClientRect().left;
    const want = snapWidth(widths, spanFromDrag(left, colWidth, gap, e.clientX, cols));
    if (want === last) return;
    last = want;
    onWidth(want);
  };
  const stop = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  };
  const end = () => {
    stop();
    onEnd();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  return stop;
}
