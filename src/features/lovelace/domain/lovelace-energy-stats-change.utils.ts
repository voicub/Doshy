import { parseDateText } from '@/features/lovelace/domain/lovelace-time.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { toWattHours } from '@/features/lovelace/domain/lovelace-format.utils';
import type { StatsBucket } from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';

// From a `recorder/statistics_during_period` answer to energy per bucket in kWh. A row carries `change` (what was added in that hour, day or month), or only the running
// `sum`, or only the raw meter `state`; in that order of trust. Negative steps never count as energy. A raw meter that restarts from zero (a reset) is read as "everything
// counted since the restart", a small dip (a glitch below 10 percent of the reading) as nothing. Pure and defensive: bad rows are skipped.

/** A drop of more than this share of the last reading is a meter reset, a smaller one a glitch (Home Assistant's own rule for total increasing sensors). */
export const RESET_DROP = 0.1;

type StatRow = { start?: unknown; end?: unknown; change?: unknown; sum?: unknown; state?: unknown };
export type EnergyDelta = { t: number; v: number };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const toMs = (v: unknown): number | null => {
  if (finite(v)) return v < 1e11 ? v * 1000 : v;
  if (typeof v === 'string') {
    const t = parseDateText(v);
    return Number.isFinite(t) ? t : null;
  }
  return null;
};

/** The time a row belongs to: the middle of its span, so a statistics day that started at another time zone's midnight still lands in the right local day. */
const rowTime = (r: StatRow): number | null => {
  const a = toMs(r.start);
  if (a === null) return null;
  const b = toMs(r.end);
  return b !== null && b > a ? a + (b - a) / 2 : a;
};

/** How much one raw reading adds to the last one: a rise counts, a reset counts the new reading, a glitch counts nothing. */
export function meterStep(prev: number, now: number): number {
  if (now >= prev) return now - prev;
  return now < prev * RESET_DROP ? now : 0;
}

/** The energy of each row (kWh as the statistic's own unit): its `change`, else the rise of `sum`, else the step of `state`. Time ordered. */
export function energyDeltas(answer: unknown, id: string): EnergyDelta[] {
  const rows = isRecord(answer) ? answer[id] : undefined;
  if (!Array.isArray(rows)) return [];
  const sorted = (rows as StatRow[])
    .flatMap((r) => {
      if (!isRecord(r)) return [];
      const t = rowTime(r);
      return t === null ? [] : [{ t, r }];
    })
    .sort((a, b) => a.t - b.t);
  const out: EnergyDelta[] = [];
  let prevSum: number | null = null;
  let prevState: number | null = null;
  for (const { t, r } of sorted) {
    let v: number | null = null;
    if (finite(r.change)) v = Math.max(0, r.change);
    else if (finite(r.sum) && prevSum !== null) v = Math.max(0, r.sum - prevSum);
    else if (finite(r.state) && prevState !== null) v = meterStep(prevState, r.state);
    if (finite(r.sum)) prevSum = r.sum;
    if (finite(r.state))
      prevState =
        prevState === null
          ? r.state
          : r.state < prevState * RESET_DROP
            ? r.state
            : Math.max(prevState, r.state);
    if (v !== null) out.push({ t, v });
  }
  return out;
}

/** Energy per bucket: each delta goes to the bucket that holds its time; empty buckets are 0. */
export function bucketEnergy(
  deltas: readonly EnergyDelta[],
  buckets: readonly StatsBucket[],
): number[] {
  const out = new Array<number>(buckets.length).fill(0);
  let i = 0;
  for (const d of deltas) {
    while (i < buckets.length - 1 && d.t >= buckets[i].end) i++;
    if (buckets.length && d.t >= buckets[i].start && d.t < buckets[i].end) out[i] += d.v;
  }
  return out;
}

/** Several statistics as one series (a grid with two meters, two solar strings). Lists must have the length of the buckets. */
export function sumSeries(series: readonly (readonly number[])[], length: number): number[] {
  const out = new Array<number>(length).fill(0);
  for (const s of series) for (let i = 0; i < length; i++) out[i] += s[i] ?? 0;
  return out;
}

/** kWh in one unit of a statistic's own unit (`Wh` 0.001, `MWh` 1000); 1 when the unit is not an energy unit or unknown. */
export function kwhPerUnit(unit: string | undefined): number {
  if (!unit) return 1;
  const wh = toWattHours(1, unit);
  return wh === null ? 1 : wh / 1000;
}
