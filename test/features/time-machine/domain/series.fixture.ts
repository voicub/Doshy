import type { NumericSeries, StateSeries } from '@/features/time-machine/domain/series.model';

/** A numeric series: buckets centred on `t`, `stepMs` wide; lo and hi default to v. */
export function numericSeries(
  o: Partial<NumericSeries> & Pick<NumericSeries, 't' | 'v'>,
): NumericSeries {
  return { kind: 'numeric', source: 'history', stepMs: 1000, lo: o.v, hi: o.v, gaps: [], ...o };
}

export const stateSeries = (t: number[], s: string[]): StateSeries => ({
  kind: 'state',
  t,
  s,
  source: 'history',
});
