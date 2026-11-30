import { drawable, UNGROUPED } from '@/features/lovelace/domain/lovelace-shape-pie.utils';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import {
  inset,
  squarify,
  squarifyGroups,
  type Rect,
  type TreeGroup,
} from '@/features/lovelace/domain/lovelace-shape-squarify.utils';

// From rows to a treemap: every row with a size becomes a cell whose area is its share of the total; with `nested` the rows of a group sit together inside a framed group cell.
// The layout always puts the largest first (that is what keeps the cells square). Pure: the card only draws what this returns.

export type TreemapItem = { key: string; value: number; row: ShapeRow };
export type TreemapCell = {
  key: string;
  row: ShapeRow;
  rect: Rect;
  frac: number;
  groupIndex: number;
};
export type TreemapFrame = {
  key: string;
  name: string;
  rect: Rect;
  header: Rect;
  value: number;
  index: number;
};
export type TreemapModel = { cells: TreemapCell[]; frames: TreemapFrame[]; total: number };

export type TreemapOptions = {
  nested: boolean;
  width: number;
  height: number;
  gap: number;
  header: number;
};

const asItems = (rows: readonly ShapeRow[]): TreemapItem[] =>
  rows.flatMap((r) => (drawable(r.value) ? [{ key: r.key, value: r.value, row: r }] : []));

export function buildTreemap(rows: readonly ShapeRow[], o: TreemapOptions): TreemapModel {
  const items = asItems(rows);
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!items.length) return { cells: [], frames: [], total: 0 };
  const area: Rect = { x: 0, y: 0, w: o.width, h: o.height };
  if (!o.nested) {
    const cells = squarify(items, area).map((c) => ({
      key: c.item.key,
      row: c.item.row,
      rect: inset(c, o.gap / 2),
      frac: c.item.value / total,
      groupIndex: 0,
    }));
    return { cells, frames: [], total };
  }
  const byGroup = new Map<string, TreemapItem[]>();
  for (const it of items) {
    const g = it.row.group?.trim() || UNGROUPED;
    byGroup.set(g, [...(byGroup.get(g) ?? []), it]);
  }
  const groups: TreeGroup<TreemapItem>[] = [...byGroup.entries()].map(([name, list]) => ({
    key: `g:${name}`,
    name,
    value: list.reduce((s, i) => s + i.value, 0),
    items: list,
  }));
  const laid = squarifyGroups(groups, inset(area, o.gap / 2), {
    header: o.header,
    pad: o.gap / 2 + 1,
  });
  const frames: TreemapFrame[] = laid.map((g, index) => ({
    key: g.group.key,
    name: g.group.name,
    rect: g.frame,
    header: g.header,
    value: g.group.value,
    index,
  }));
  const cells = laid.flatMap((g, gi) =>
    g.cells.map((c) => ({
      key: c.item.key,
      row: c.item.row,
      rect: inset(c, o.gap / 2),
      frac: c.item.value / total,
      groupIndex: gi,
    })),
  );
  return { cells, frames, total };
}
