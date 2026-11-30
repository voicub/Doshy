import {
  bulletBands,
  commonScale,
  defaultBands,
  fraction,
  gridTicks,
  rankRows,
  stackSegments,
  type Band,
  type BandInput,
} from '@/features/lovelace/domain/lovelace-shape-bar.utils';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';

// From rows to bars: sorted and cut for a ranking, each row placed on its scale (the shared one, or its own min and max in progress mode), with its target, its stacked segments
// and its bullet bands as fractions of that scale. Pure: the card only draws what this returns.

export type BarModeName = 'bars' | 'ranking' | 'bullet' | 'progress';

export type BarOptions = {
  mode: BarModeName;
  sort?: 'none' | 'desc' | 'asc';
  top?: number;
  min?: number;
  max?: number;
  target?: number;
  bands?: readonly BandInput[];
};

export type BarSegment = {
  key: string;
  name: string;
  color?: string;
  value: number;
  from: number;
  to: number;
};

export type BarRow = {
  row: ShapeRow;
  rank: number;
  min: number;
  max: number;
  /** 0..1 of the scale */ frac: number;
  /** the target as 0..1, when there is one */ target?: number;
  targetValue?: number;
  segments: BarSegment[];
  bands: Band[];
};

export type BarModel = {
  rows: BarRow[];
  scale: { min: number; max: number };
  ticks: { value: number; at: number }[];
  unit: string;
};

export const PROGRESS_MAX = 100;

export function buildBars(rows: readonly ShapeRow[], o: BarOptions): BarModel {
  const order = o.sort ?? (o.mode === 'ranking' ? 'desc' : 'none');
  const ranked = rankRows(rows, order, o.top);
  const progress = o.mode === 'progress';
  const scale = commonScale(
    ranked.flatMap((r) => [r.value, r.target ?? o.target]),
    { min: o.min, max: o.max },
  );
  const out = ranked.map((r): BarRow => {
    const min = r.min ?? (progress ? (o.min ?? 0) : scale.min);
    const max = r.max ?? (progress ? (o.max ?? PROGRESS_MAX) : scale.max);
    const target = r.target ?? o.target;
    const parts = r.parts ?? [];
    const segs = stackSegments(
      parts.map((p) => p.value),
      min,
      max,
    );
    const bandsIn = o.bands?.length ? o.bands : defaultBands(min, max);
    return {
      row: r,
      rank: r.rank,
      min,
      max,
      frac: fraction(r.value, min, max),
      target: target === undefined ? undefined : fraction(target, min, max),
      targetValue: target,
      segments: parts.map((p, i) => ({
        key: p.key,
        name: p.name,
        color: p.color,
        value: p.value,
        from: segs[i].from,
        to: segs[i].to,
      })),
      bands: o.mode === 'bullet' ? bulletBands(bandsIn, min, max) : [],
    };
  });
  return {
    rows: out,
    scale,
    ticks: gridTicks(scale.min, scale.max),
    unit: ranked.find((r) => r.unit)?.unit ?? '',
  };
}
