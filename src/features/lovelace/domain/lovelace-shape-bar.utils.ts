import { niceTicks } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { niceCeil } from '@/features/lovelace/domain/lovelace-shape-radar.utils';

// Bar maths: where a value sits on a scale, the common scale of a set of rows, ranking, stacked segments and bullet bands. Pure.

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** A value as 0..1 between `min` and `max`; missing values and empty scales read 0. */
export function fraction(value: number | null | undefined, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !(max > min)) return 0;
  return clamp01((value - min) / (max - min));
}

/** The scale shared by bars: `min` (default 0) up to `max`, or the largest value (and target) rounded up to a nice number. Never an empty scale. */
export function commonScale(
  values: readonly (number | null | undefined)[],
  opts: { min?: number; max?: number } = {},
): { min: number; max: number } {
  const min = opts.min ?? 0;
  if (opts.max !== undefined && opts.max > min) return { min, max: opts.max };
  const top = Math.max(
    min,
    ...values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)),
  );
  return { min, max: top > min ? niceCeil(top) : min + 1 };
}

export type RankInput = { value: number | null };

/**
 * Ranking: rows with a number first, largest (`desc`) or smallest (`asc`) first, cut to `top`; unavailable rows go last and are cut first. `none` keeps the order given. Each row gets
 * its place (1 is the first shown).
 */
export function rankRows<T extends RankInput>(
  rows: readonly T[],
  order: 'desc' | 'asc' | 'none',
  top?: number,
): (T & { rank: number })[] {
  const live = rows.filter((r) => r.value !== null);
  const gone = rows.filter((r) => r.value === null);
  const sorted =
    order === 'none'
      ? rows.slice()
      : [
          ...live
            .slice()
            .sort((a, b) =>
              order === 'desc'
                ? (b.value as number) - (a.value as number)
                : (a.value as number) - (b.value as number),
            ),
          ...gone,
        ];
  const cut = top && top > 0 ? sorted.slice(0, Math.floor(top)) : sorted;
  return cut.map((r, i) => ({ ...r, rank: i + 1 }));
}

export type Segment = { from: number; to: number };

/** The stack of parts as 0..1 segments of the scale, one after the other from the scale's start; a part never runs past the end of the scale. */
export function stackSegments(parts: readonly number[], min: number, max: number): Segment[] {
  let at = 0;
  return parts.map((p) => {
    const w = Math.max(0, fraction(min + (Number.isFinite(p) ? p : 0), min, max));
    const seg = { from: at, to: clamp01(at + w) };
    at = seg.to;
    return seg;
  });
}

export type BandInput = { to: number; color?: string };
export type Band = Segment & { color?: string };

/** The qualitative bands behind a bullet bar: each runs from the end of the one before to its `to` (sorted, clamped to the scale). */
export function bulletBands(bands: readonly BandInput[], min: number, max: number): Band[] {
  let at = 0;
  return bands
    .filter((b) => Number.isFinite(b.to))
    .slice()
    .sort((a, b) => a.to - b.to)
    .flatMap((b) => {
      const to = fraction(b.to, min, max);
      if (to <= at) return [];
      const band = { from: at, to, color: b.color };
      at = to;
      return [band];
    });
}

/** The default bands when none are given: thirds of the scale, to be tinted by the card. */
export const defaultBands = (min: number, max: number): BandInput[] =>
  [1, 2, 3].map((i) => ({ to: min + ((max - min) * i) / 3 }));

/** Grid ticks for a scale as `{ value, at }` (at 0..1), about `count` of them, only those inside the scale. */
export function gridTicks(min: number, max: number, count = 4): { value: number; at: number }[] {
  return niceTicks(min, max, count)
    .filter((v) => v >= min && v <= max)
    .map((value) => ({ value, at: fraction(value, min, max) }));
}
