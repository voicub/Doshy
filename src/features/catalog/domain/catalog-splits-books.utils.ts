import type { Def, Part } from './catalog.utils';
import type { Lift } from './catalog-split-kit.utils';

const BOOK_COLOURS = new Set(['#b7503c', '#4a6b8a', '#d9a02c', '#5b7a5e', '#e8e0d0', '#7a5a8a']);
const ROW_GAP = 0.1; // books of one shelf share a base, shelves are far apart

// The generators stand every book as a 4 cm wide painted box in this palette; nothing else in the shelf pieces matches.
const isBook = (p: Part) =>
  (p.shape ?? 'box') === 'box' && p.s[0] === 0.04 && !p.detail && BOOK_COLOURS.has(p.c);

/** Inclusive run of part indices. */
export const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** One lift per shelf row of books. Kinds are `<id>_books` for the lowest shelf, then `<id>_books_2`, ... */
export function bookRows(d: Def, id: string): Lift[] {
  const byHeight = d.parts
    .flatMap((p, i) => (isBook(p) ? [{ i, y: p.p[1] }] : []))
    .sort((a, b) => a.y - b.y);
  const rows: number[][] = [];
  let last = -Infinity;
  for (const { i, y } of byHeight) {
    if (y - last > ROW_GAP) rows.push([]);
    rows[rows.length - 1].push(i);
    last = y;
  }
  return rows.map((row, n) => {
    const sorted = [...row].sort((a, b) => a - b);
    // one kind per shelf (bottom first): equal rows differ by float rounding once re-centred, so they are not merged
    const kind = `${id}_books${n ? `_${n + 1}` : ''}`;
    return {
      kind,
      label: `Books, row of ${sorted.length}`,
      parts: sorted,
      tags: 'books book row',
    };
  });
}
