// Turns the history layer's series (src/features/time-machine/domain/series.model.ts: uniform buckets with gaps, or state changes) into the step series the thermal maths
// reads (`Series` of the Live feature). A bucket becomes one step from its start to its end; a hole between two buckets (or after the last one) becomes a NaN step, so a gap is
// never filled by holding the last reading. `pick` chooses what a bucket says: its mean, or its lowest or highest reading (for the "lowest" and "highest" views).
import type { Series } from '@/features/live/domain/stats.utils';
import type { EntitySeries } from '@/features/time-machine/domain/series.model';

export type Pick = 'v' | 'lo' | 'hi';

export function toStepSeries(s: EntitySeries | undefined, pick: Pick = 'v'): Series | undefined {
  if (!s) return undefined;
  if (s.kind === 'state') return { kind: 'state', changes: s.t.map((t, i) => ({ t, s: s.s[i] })) };
  const half = s.stepMs / 2;
  const t: number[] = [];
  const v: number[] = [];
  let prevEnd = -Infinity;
  for (let i = 0; i < s.t.length; i++) {
    const start = s.t[i] - half;
    if (start > prevEnd + 1 && t.length) {
      // a hole before this bucket: the previous step ends where its bucket did
      t.push(prevEnd);
      v.push(NaN);
    }
    t.push(start);
    v.push(s[pick][i]);
    prevEnd = s.t[i] + half;
  }
  if (t.length) {
    t.push(prevEnd);
    v.push(NaN);
  }
  return { kind: 'num', t, v };
}

/** Every series of a bundle as step series, keyed like the bundle. */
export function toStepSeriesMap(
  series: Record<string, EntitySeries>,
  pick: Pick = 'v',
): Record<string, Series | undefined> {
  return Object.fromEntries(Object.entries(series).map(([k, s]) => [k, toStepSeries(s, pick)]));
}
