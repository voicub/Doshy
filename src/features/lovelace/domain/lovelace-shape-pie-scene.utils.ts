import {
  arcPath,
  drawable,
  layoutSlices,
  mergeOther,
  roseRadius,
  sortItems,
  sunburstLayout,
  TAU,
  UNGROUPED,
  type SortOrder,
} from '@/features/lovelace/domain/lovelace-shape-pie.utils';
import type { PieVariant } from '@/features/lovelace/domain/doshy-pie.spec';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';

// From rows to a drawable pie: drop what has no size, sort, merge the small ones into "other", hide what the legend switched off, lay the slices out for the variant (pie, donut,
// half, rose, sunburst) and give every slice its path. Pure: the card only draws what this returns.

export type PieItem = {
  key: string;
  name: string;
  value: number;
  unit: string;
  color?: string;
  group?: string;
  entity?: string;
  icon?: string;
  mergedNames?: string[];
};

export type PieSlice = {
  key: string;
  item: PieItem;
  /** 1: the only ring, or the sunburst's inner (group) ring; 2: the sunburst's outer ring */ ring:
    1 | 2;
  a0: number;
  a1: number;
  mid: number;
  /** share of the visible total, 0..1 */ frac: number;
  r0: number;
  r1: number;
  d: string;
  /** sunburst: index of the group (colour source) and the place of the row inside it */ groupIndex: number;
  leafIndex: number;
  leafCount: number;
};

export type PieOptions = {
  variant: PieVariant;
  sort: SortOrder;
  minPercent: number;
  top: number;
  otherLabel: string;
  hidden: ReadonlySet<string>;
  /** 0..1 of the radius */ inner: number;
  /** degrees clockwise from the top */ start: number;
  /** px between slices */ gap: number;
  /** px */ corner: number;
  roseMode: 'area' | 'radius';
  cx: number;
  cy: number;
  radius: number;
};

export type PieScene = {
  /** every item with a size, in drawing order (hidden ones included, for the legend) */ items: PieItem[];
  /** the slices drawn (ring 1, then ring 2) */ slices: PieSlice[];
  /** the sunburst groups, in order */ groups: { key: string; name: string; value: number }[];
  total: number;
  /** the radius where the hole ends (0 for a pie) */ hole: number;
  sweep: number;
  start: number;
};

export const OTHER_KEY = 'other';
export const GROUP_PREFIX = 'g:';

export function itemsFromRows(rows: readonly ShapeRow[]): PieItem[] {
  return rows.flatMap((r) =>
    drawable(r.value)
      ? [
          {
            key: r.key,
            name: r.name,
            value: r.value,
            unit: r.unit,
            color: r.color,
            group: r.group,
            entity: r.entity,
            icon: r.icon,
          },
        ]
      : [],
  );
}

/** Sort, then merge into "other" (the bucket goes last, whatever the order). */
export function arrangeItems(
  items: readonly PieItem[],
  o: Pick<PieOptions, 'sort' | 'minPercent' | 'top' | 'otherLabel'>,
): PieItem[] {
  const sorted = sortItems(items, o.sort);
  const { kept, merged } = mergeOther(sorted, { minPercent: o.minPercent, top: o.top });
  if (!merged.length) return kept;
  const other: PieItem = {
    key: OTHER_KEY,
    name: o.otherLabel || 'Other',
    value: merged.reduce((s, i) => s + i.value, 0),
    unit: merged[0].unit,
    mergedNames: merged.map((m) => m.name),
  };
  return [...kept, other];
}

const slice = (
  item: PieItem,
  s: { a0: number; a1: number; mid: number; frac: number },
  o: { ring: 1 | 2; r0: number; r1: number; cx: number; cy: number; corner: number },
  extra: Partial<PieSlice> = {},
): PieSlice => ({
  key: item.key,
  item,
  ring: o.ring,
  a0: s.a0,
  a1: s.a1,
  mid: s.mid,
  frac: s.frac,
  r0: o.r0,
  r1: o.r1,
  d: arcPath(o.cx, o.cy, o.r0, o.r1, s.a0, s.a1, o.corner),
  groupIndex: 0,
  leafIndex: 0,
  leafCount: 1,
  ...extra,
});

export function buildPie(rows: readonly ShapeRow[], o: PieOptions): PieScene {
  const all = arrangeItems(itemsFromRows(rows), o);
  const groupOf = (i: PieItem): string => `${GROUP_PREFIX}${i.group?.trim() || UNGROUPED}`;
  const shown = all.filter(
    (i) => !o.hidden.has(i.key) && !(o.variant === 'sunburst' && o.hidden.has(groupOf(i))),
  );
  const total = shown.reduce((s, i) => s + i.value, 0);
  const half = o.variant === 'half';
  const start = half ? -Math.PI / 2 : (o.start * Math.PI) / 180;
  const sweep = half ? Math.PI : TAU;
  const R = o.radius;
  const hole =
    o.variant === 'pie'
      ? 0
      : o.variant === 'rose'
        ? R * o.inner * 0.5
        : o.variant === 'sunburst'
          ? R * Math.min(o.inner, 0.5)
          : R * o.inner;
  const base = { cx: o.cx, cy: o.cy, corner: o.corner };
  const scene: PieScene = { items: all, slices: [], groups: [], total, hole, sweep, start };
  if (!shown.length) return scene;

  if (o.variant === 'sunburst') {
    const inner = hole + (R - hole) * 0.4;
    const ring2 = inner + 3;
    const order = { order: o.sort, start, sweep, gap: o.gap / Math.max(1, (hole + R) / 2) };
    const sb = sunburstLayout(
      shown.map((i) => ({ key: i.key, group: i.group, value: i.value })),
      order,
    );
    const full = sunburstLayout(
      all.map((i) => ({ key: i.key, group: i.group, value: i.value })),
      order,
    ).groups;
    const place = new Map(full.map((g, i) => [g.group, i]));
    const byKey = new Map(shown.map((i) => [i.key, i]));
    const counts = new Map<number, number>();
    for (const l of sb.leaves) counts.set(l.groupIndex, (counts.get(l.groupIndex) ?? 0) + 1);
    const seen = new Map<number, number>();
    scene.groups = full.map((g) => ({
      key: `${GROUP_PREFIX}${g.group}`,
      name: g.group,
      value: g.value,
    }));
    const groupSlices = sb.groups.map((g) =>
      slice(
        { key: `${GROUP_PREFIX}${g.group}`, name: g.group, value: g.value, unit: shown[0].unit },
        g,
        { ...base, ring: 1, r0: hole, r1: inner },
        { groupIndex: place.get(g.group) ?? g.index },
      ),
    );
    const leafSlices = sb.leaves.map((l) => {
      const item = byKey.get(l.key) as PieItem;
      const idx = seen.get(l.groupIndex) ?? 0;
      seen.set(l.groupIndex, idx + 1);
      return slice(
        item,
        l,
        { ...base, ring: 2, r0: ring2, r1: R },
        {
          groupIndex: place.get(l.group) ?? l.groupIndex,
          leafIndex: idx,
          leafCount: counts.get(l.groupIndex) ?? 1,
        },
      );
    });
    scene.slices = [...groupSlices, ...leafSlices];
    return scene;
  }

  const gapAngle = o.gap / Math.max(1, o.variant === 'pie' ? R * 0.6 : (hole + R) / 2);
  const angles =
    o.variant === 'rose'
      ? layoutSlices(
          shown.map(() => 1),
          { start, sweep, gap: gapAngle },
        )
      : layoutSlices(
          shown.map((i) => i.value),
          { start, sweep, gap: gapAngle },
        );
  const max = Math.max(...shown.map((i) => i.value));
  scene.slices = shown.flatMap((item, i) => {
    const a = angles[i];
    if (!a) return [];
    const r1 = o.variant === 'rose' ? roseRadius(item.value, max, hole, R, o.roseMode) : R;
    return [
      slice(
        item,
        { ...a, frac: item.value / total },
        { ...base, ring: 1, r0: hole, r1 },
        { leafIndex: i, leafCount: shown.length },
      ),
    ];
  });
  return scene;
}

export const PIE_VIEW_WIDTH = 320;

/** The drawing box (user units): a square, or a half as tall for the half donut; the margin leaves room for outside labels. */
export function pieGeometry(
  variant: PieVariant,
  outsideLabels: boolean,
): { w: number; h: number; cx: number; cy: number; radius: number } {
  const margin = outsideLabels ? 48 : 10;
  const radius = PIE_VIEW_WIDTH / 2 - margin;
  const cy = variant === 'half' ? margin + radius : PIE_VIEW_WIDTH / 2;
  return {
    w: PIE_VIEW_WIDTH,
    h: variant === 'half' ? cy + 14 : PIE_VIEW_WIDTH,
    cx: PIE_VIEW_WIDTH / 2,
    cy,
    radius,
  };
}
