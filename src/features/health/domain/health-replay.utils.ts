// A past moment from history: Home Assistant states as they were at `at`, rebuilt from the history series of the entities discovery found, so the summary code runs unchanged on them.
// Pure. A series that has nothing at that moment (a gap, before its first record) makes the entity `unavailable`, never a guess.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { METRIC_BY_ID } from './health-metrics.constants';
import type { HealthStates, MetricMatch } from './health.model';

/** What the history layer answers per entity (`EntitySeries` fits). */
export type PastSeries =
  | {
      kind: 'numeric';
      t: readonly number[];
      v: readonly number[];
      hi?: readonly number[];
      stepMs: number;
      unit?: string;
    }
  | { kind: 'state'; t: readonly number[]; s: readonly string[] };

const lastAtOrBefore = (t: readonly number[], at: number): number => {
  let lo = 0;
  let hi = t.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= at) [found, lo] = [mid, mid + 1];
    else hi = mid - 1;
  }
  return found;
};

/** The reading of one series at `at`: a total since midnight takes the highest reading of its bucket (a bucket mean is lower than the total reached), the others the mean. null: nothing then. */
function readingAt(
  s: PastSeries,
  at: number,
  cumulative: boolean,
): { text: string; time: number } | null {
  if (s.kind === 'state') {
    const i = lastAtOrBefore(s.t, at);
    return i < 0 ? null : { text: s.s[i], time: s.t[i] };
  }
  const i = lastAtOrBefore(s.t, at + s.stepMs / 2);
  if (i < 0 || at - s.t[i] > s.stepMs * 1.5) return null;
  const v = cumulative ? (s.hi?.[i] ?? s.v[i]) : s.v[i];
  return { text: String(v), time: Math.min(s.t[i], at) };
}

/** The states of the matched entities as they were at `at`. Attributes (unit, names) come from the live state; the value and the time of the report from the series. */
export function statesAt(
  live: HealthStates,
  matches: readonly MetricMatch[],
  series: Readonly<Record<string, PastSeries | undefined>>,
  at: number,
): HealthStates {
  const out: Record<string, HAState> = {};
  for (const m of matches) {
    const base = live[m.entity];
    const s = series[m.entity];
    if (!base) continue;
    const r = s ? readingAt(s, at, METRIC_BY_ID[m.metric].kind === 'cumulative') : null;
    const attributes =
      s?.kind === 'numeric' && s.unit
        ? { ...base.attributes, unit_of_measurement: s.unit }
        : base.attributes;
    out[m.entity] = r
      ? {
          ...base,
          state: r.text,
          attributes,
          last_reported: new Date(r.time).toISOString(),
          last_updated: undefined,
          last_changed: undefined,
        }
      : {
          ...base,
          state: 'unavailable',
          attributes,
          last_reported: undefined,
          last_updated: undefined,
          last_changed: undefined,
        };
  }
  return out;
}
