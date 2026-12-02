// One number per room for the Rooms layer: the value right now (from the live states, which the history replay swaps for the past), or an aggregate over a range
// (average, lowest, highest, time above or below the comfort band, time occupied) from history series. Pure: no React, no store, no clock.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { heatReading, type HeatMetric } from '@/features/live/domain/heatmap.utils';
import { isNumeric, type Series } from '@/features/live/domain/stats.utils';
import {
  HOUR_MS,
  numSegments,
  numStats,
  onSegments,
  overlapMs,
  unionIntervals,
  type NumStats,
  type Seg,
} from './series-math.utils';
import type { RoomPicks } from './room-sensors.utils';
import { THERMAL_DEFS, bandOf, type Aggregate } from './thermal-metrics.utils';
import type { ResolvedThermal, ThermalMetric } from './thermal.model';

export type SeriesMap = Record<string, Series | undefined>;
export type RoomValue = {
  roomId: string;
  /** What is coloured, in the unit of `unitOf(metric, agg)`; null when the room has no usable data. */
  value: number | null;
  /** Share of the range the sensors had data for, 0..1 (1 for a live reading). */
  coverage: number;
  /** The entities behind the number. */
  entities: string[];
  stats?: NumStats;
};
export type MetricQuery = {
  metric: ThermalMetric;
  agg: Aggregate;
  /** Absent: the live state of each sensor. */
  range?: { from: number; to: number };
  comfort: ResolvedThermal['comfort'];
};

const FAHRENHEIT = ['°F', 'F'];
const unit = (st: HAState | undefined) => st?.attributes.unit_of_measurement ?? '';

/** The conversion of one entity's raw value into the metric's unit (Fahrenheit to Celsius, kW to W), or null when the value is a glitch. */
function converter(metric: ThermalMetric, st: HAState | undefined): (v: number) => number | null {
  const [lo, hi] = THERMAL_DEFS[metric].valid;
  const k = metric === 'power' && unit(st) === 'kW' ? 1000 : 1;
  const f = metric === 'temperature' && FAHRENHEIT.includes(unit(st));
  return (v) => {
    const x = f ? ((v - 32) * 5) / 9 : v * k;
    return Number.isFinite(x) && x >= lo && x <= hi ? x : null;
  };
}

/** Summed step function of several lists of segments (power of all a room's sensors): the sum where at least one list has a value. */
export function sumSegments(lists: readonly Seg[][]): Seg[] {
  const cuts = [...new Set(lists.flatMap((l) => l.flatMap((g) => [g.t0, g.t1])))].sort(
    (a, b) => a - b,
  );
  const idx = lists.map(() => 0);
  const out: Seg[] = [];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const [a, b] = [cuts[c], cuts[c + 1]];
    let sum = 0;
    let any = false;
    lists.forEach((l, k) => {
      while (idx[k] < l.length && l[idx[k]].t1 <= a) idx[k]++;
      const g = l[idx[k]];
      if (g && g.t0 <= a && g.t1 >= b) {
        sum += g.v;
        any = true;
      }
    });
    if (any) out.push({ t0: a, t1: b, v: sum });
  }
  return out;
}

/** A room's value over time as segments in the metric's unit: the first usable sensor, the sum of the sensors for power, 100 or 0 for occupancy (0 only where a sensor had data). */
export function roomSegments(
  metric: ThermalMetric,
  ids: readonly string[],
  series: SeriesMap,
  states: Record<string, HAState>,
  from: number,
  to: number,
): Seg[] {
  if (metric === 'occupancy') {
    const have = ids.filter((i) => series[i]);
    if (!have.length) return [];
    const on = unionIntervals(have.map((i) => onSegments(series[i], from, to)));
    const out: Seg[] = [];
    let cur = from;
    for (const iv of on) {
      if (iv.start > cur) out.push({ t0: cur, t1: iv.start, v: 0 });
      out.push({ t0: iv.start, t1: iv.end, v: 100 });
      cur = iv.end;
    }
    if (cur < to) out.push({ t0: cur, t1: to, v: 0 });
    return out;
  }
  const hold = THERMAL_DEFS[metric].holdH * HOUR_MS;
  const lists = ids.map((i) => {
    const conv = converter(metric, states[i]);
    return numSegments(series[i], from, to, hold).flatMap((g) => {
      const v = conv(g.v);
      return v === null ? [] : [{ ...g, v }];
    });
  });
  return metric === 'power' ? sumSegments(lists) : (lists.find((l) => l.length) ?? []);
}

function liveValue(
  metric: ThermalMetric,
  ids: readonly string[],
  states: Record<string, HAState>,
): number | null {
  if (metric === 'occupancy') {
    const live = ids.map((i) => states[i]?.state).filter((s) => s === 'on' || s === 'off');
    return live.length ? (live.includes('on') ? 100 : 0) : null;
  }
  if (metric === 'power') {
    const parts = ids.flatMap((i) => {
      const st = states[i];
      return st && isNumeric(st.state) ? [converter('power', st)(Number(st.state))] : [];
    });
    const ok = parts.filter((p): p is number => p !== null);
    return ok.length ? ok.reduce((a, b) => a + b, 0) : null;
  }
  const r = ids.map((i) => heatReading(states[i], metric as HeatMetric)).find(Boolean);
  return r ? r.value : null;
}

function rangeValue(
  q: MetricQuery & { range: { from: number; to: number } },
  ids: readonly string[],
  series: SeriesMap,
  states: Record<string, HAState>,
): Omit<RoomValue, 'roomId' | 'entities'> {
  const { from, to } = q.range;
  const none = { value: null, coverage: 0 };
  if (q.metric === 'occupancy') {
    const have = ids.filter((i) => series[i]);
    if (!have.length) return none;
    const share = overlapMs(
      unionIntervals(have.map((i) => onSegments(series[i], from, to))),
      from,
      to,
    );
    return { value: (100 * share) / Math.max(1, to - from), coverage: 1 };
  }
  const st = numStats(
    roomSegments(q.metric, ids, series, states, from, to),
    from,
    to,
    bandOf(q.metric, q.comfort),
  );
  if (!st) return none;
  const value =
    q.agg === 'min'
      ? st.min
      : q.agg === 'max'
        ? st.max
        : q.agg === 'above'
          ? (st.above ?? 0) * 100
          : q.agg === 'below'
            ? (st.below ?? 0) * 100
            : st.mean;
  return { value, coverage: st.coverage, stats: st };
}

/** One value per room id of `picks`. */
export function roomValues(
  picks: Record<string, RoomPicks>,
  q: MetricQuery,
  series: SeriesMap,
  states: Record<string, HAState>,
): Record<string, RoomValue> {
  const out: Record<string, RoomValue> = {};
  for (const [roomId, p] of Object.entries(picks)) {
    const ids = p[q.metric]?.ids ?? [];
    if (!ids.length) continue;
    const base = q.range
      ? rangeValue({ ...q, range: q.range }, ids, series, states)
      : { value: liveValue(q.metric, ids, states), coverage: 1 };
    out[roomId] = { roomId, entities: [...ids], ...base };
  }
  return out;
}
