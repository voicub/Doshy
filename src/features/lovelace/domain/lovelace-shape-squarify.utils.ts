// Squarified treemaps (Bruls, Huizing, van Wijk): cells with areas proportional to their values and aspect ratios as near to 1 as the layout allows, plus nested groups. Pure.

export type Rect = { x: number; y: number; w: number; h: number };
export type TreeItem = { key: string; value: number };
export type Cell<T extends TreeItem = TreeItem> = Rect & { item: T };

const worst = (areas: readonly number[], side: number): number => {
  const sum = areas.reduce((s, a) => s + a, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
};

/** Items with a positive finite value, largest first. */
const usable = <T extends TreeItem>(items: readonly T[]): T[] =>
  items.filter((i) => Number.isFinite(i.value) && i.value > 0).sort((a, b) => b.value - a.value);

/** The cells of `items` filling `rect`; items with no positive value are left out; empty input or an empty rect gives no cells. */
export function squarify<T extends TreeItem>(items: readonly T[], rect: Rect): Cell<T>[] {
  const list = usable(items);
  if (!list.length || !(rect.w > 0) || !(rect.h > 0)) return [];
  const total = list.reduce((s, i) => s + i.value, 0);
  const scale = (rect.w * rect.h) / total;
  const out: Cell<T>[] = [];
  let free: Rect = { ...rect };
  let row: T[] = [];
  const rowAreas = (extra?: T): number[] =>
    [...row, ...(extra ? [extra] : [])].map((i) => i.value * scale);

  const flush = () => {
    if (!row.length) return;
    const areas = rowAreas();
    const sum = areas.reduce((s, a) => s + a, 0);
    const horizontal = free.w >= free.h; // lay the row along the short side
    if (horizontal) {
      const colW = sum / free.h;
      let y = free.y;
      row.forEach((item, i) => {
        const h = areas[i] / colW;
        out.push({ x: free.x, y, w: colW, h, item });
        y += h;
      });
      free = { x: free.x + colW, y: free.y, w: free.w - colW, h: free.h };
    } else {
      const rowH = sum / free.w;
      let x = free.x;
      row.forEach((item, i) => {
        const w = areas[i] / rowH;
        out.push({ x, y: free.y, w, h: rowH, item });
        x += w;
      });
      free = { x: free.x, y: free.y + rowH, w: free.w, h: free.h - rowH };
    }
    row = [];
  };

  for (const item of list) {
    const side = Math.min(free.w, free.h);
    if (row.length && worst(rowAreas(item), side) > worst(rowAreas(), side)) flush();
    row.push(item);
  }
  flush();
  return out;
}

/** A rect shrunk by `by` on every side (never below nothing): the gap between cells, or room for a group's frame. */
export const inset = (r: Rect, by: number): Rect => {
  const d = Math.min(by, r.w / 2, r.h / 2);
  return { x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d };
};

export type TreeGroup<T extends TreeItem = TreeItem> = {
  key: string;
  name: string;
  value: number;
  items: T[];
};
export type GroupCell<T extends TreeItem = TreeItem> = {
  group: TreeGroup<T>;
  frame: Rect;
  header: Rect;
  cells: Cell<T>[];
};

/**
 * Nested layout: the groups (each worth the sum of its items) fill `rect`, and inside each group's frame (minus a `header` strip for its title when it is tall enough) its items
 * are squarified. `pad` is the gap inside a frame.
 */
export function squarifyGroups<T extends TreeItem>(
  groups: readonly TreeGroup<T>[],
  rect: Rect,
  opts: { header?: number; pad?: number } = {},
): GroupCell<T>[] {
  const header = opts.header ?? 18;
  const pad = opts.pad ?? 2;
  return squarify(
    groups.map((g) => ({ key: g.key, value: g.value, g })),
    rect,
  ).map(({ item, ...frame }) => {
    const hdr = frame.h > header * 2.4 && frame.w > 48 ? header : 0;
    const body = inset({ x: frame.x, y: frame.y + hdr, w: frame.w, h: frame.h - hdr }, pad);
    return {
      group: item.g,
      frame,
      header: { x: frame.x, y: frame.y, w: frame.w, h: hdr },
      cells: squarify(item.g.items, body),
    };
  });
}
