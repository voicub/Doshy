/**
 * Pure helpers of the in-place edit mode of `/m/<id>` (docs/mobile.md): where a dragged card lands, how wide a resize drag makes it, what a key does,
 * how far a card moved on screen (FLIP) and how fast the page scrolls near its edges. No DOM here: the callers measure and pass plain numbers.
 */

export type EditRect = { left: number; top: number; width: number; height: number };

/** What a key does to the focused card. `edge` (Shift) sends a move to the first or last place. */
export type KeyAction =
  | { do: 'move'; by: -1 | 1; edge: boolean }
  | { do: 'resize'; by: -1 | 1 }
  | { do: 'remove' }
  | { do: 'settings' };

export function keyAction(key: string, shift = false): KeyAction | null {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return { do: 'move', by: -1, edge: shift };
    case 'ArrowRight':
    case 'ArrowDown':
      return { do: 'move', by: 1, edge: shift };
    case '+':
    case '=':
      return { do: 'resize', by: 1 };
    case '-':
    case '_':
      return { do: 'resize', by: -1 };
    case 'Delete':
    case 'Backspace':
      return { do: 'remove' };
    case 'Enter':
      return { do: 'settings' };
    default:
      return null;
  }
}

/** The place `from` moves to with one arrow key (or all the way with `edge`), kept inside 0..count-1. */
export function keyTarget(from: number, count: number, by: -1 | 1, edge: boolean): number {
  const last = Math.max(0, count - 1);
  return edge ? (by < 0 ? 0 : last) : Math.min(last, Math.max(0, from + by));
}

const centreX = (r: EditRect) => r.left + r.width / 2;

/** Rows of rectangles in reading order: a rectangle starts a new row when it begins below the middle of the first one of the row before. */
function rowsOf(rects: readonly EditRect[]): number[][] {
  const rows: number[][] = [];
  rects.forEach((r, i) => {
    const row = rows[rows.length - 1];
    const first = row && rects[row[0]!]!;
    if (row && first && r.top < first.top + first.height / 2) row.push(i);
    else rows.push([i]);
  });
  return rows;
}

/**
 * The slot (index in `rects`, which are the cards in reading order) a card dragged to the pointer (x, y) would take: first the row the pointer is in (the nearest
 * row by its vertical middle), then the card of that row whose centre is nearest sideways. While the pointer stays inside the slot `from` keeps it, so a card
 * does not flicker between two places. No rectangles: 0.
 */
export function dropIndex(rects: readonly EditRect[], x: number, y: number, from: number): number {
  if (rects.length === 0) return 0;
  const own = rects[from];
  if (
    own &&
    x >= own.left &&
    x <= own.left + own.width &&
    y >= own.top &&
    y <= own.top + own.height
  )
    return from;
  let best = 0;
  let bestGap = Infinity;
  for (const row of rowsOf(rects)) {
    const top = Math.min(...row.map((i) => rects[i]!.top));
    const bottom = Math.max(...row.map((i) => rects[i]!.top + rects[i]!.height));
    const gap = y < top ? top - y : y > bottom ? y - bottom : 0;
    if (gap >= bestGap) continue;
    bestGap = gap;
    best = row.reduce(
      (a, i) => (Math.abs(centreX(rects[i]!) - x) < Math.abs(centreX(rects[a]!) - x) ? i : a),
      row[0]!,
    );
  }
  return best;
}

/** How many columns a card spans when its right edge is dragged to `pointerX` (1..columns). `colWidth` is one column, `gap` the grid gap. */
export function spanFromDrag(
  cardLeft: number,
  colWidth: number,
  gap: number,
  pointerX: number,
  columns: number,
): number {
  const max = Math.max(1, Math.floor(columns));
  const unit = colWidth + gap;
  if (!(unit > 0)) return 1;
  const span = Math.round((pointerX - cardLeft + gap) / unit);
  return Math.min(max, Math.max(1, span));
}

/** The widths (in columns) a card of a kind that offers `sizes` can take on a grid of `columns`. */
export const widthsOf = (sizes: readonly number[], columns: number): number[] => [
  ...new Set(sizes.map((s) => Math.min(s, columns))),
];

/** The size to store for a card shown `w` columns wide: the full width keeps the widest stored size the kind offers, so it stays full if the grid grows. */
export const storedSize = (sizes: readonly number[], w: number, columns: number): number =>
  w === columns ? Math.max(w, ...sizes.filter((x) => x >= w)) : w;

/** The allowed width nearest to `want`, and from `current` one step toward `by` (the same one when already at the end). */
export const snapWidth = (widths: readonly number[], want: number): number =>
  widths.reduce((a, w) => (Math.abs(w - want) < Math.abs(a - want) ? w : a), widths[0] ?? 1);

export function stepWidth(widths: readonly number[], current: number, by: -1 | 1): number {
  const sorted = [...widths].sort((a, b) => a - b);
  const next =
    by > 0 ? sorted.find((w) => w > current) : [...sorted].reverse().find((w) => w < current);
  return next ?? current;
}

/** How far a box that was at `before` appears to have jumped back from `after` (the start of a FLIP animation), or null when it did not move. */
export function flipDelta(before: EditRect, after: EditRect): { x: number; y: number } | null {
  const x = before.left - after.left;
  const y = before.top - after.top;
  return Math.abs(x) < 0.5 && Math.abs(y) < 0.5 ? null : { x, y };
}

/** Pixels to scroll this frame while dragging at `pointerY` inside a scroller spanning `top`..`bottom`: negative up, positive down, 0 in the middle. */
export function autoScrollSpeed(
  pointerY: number,
  top: number,
  bottom: number,
  edge = 72,
  max = 14,
): number {
  const zone = Math.min(edge, Math.max(0, (bottom - top) / 2));
  if (zone <= 0) return 0;
  if (pointerY < top + zone) return -Math.min(max, (max * (top + zone - pointerY)) / zone);
  if (pointerY > bottom - zone) return Math.min(max, (max * (pointerY - (bottom - zone))) / zone);
  return 0;
}
