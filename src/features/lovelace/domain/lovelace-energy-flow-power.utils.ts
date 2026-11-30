import { toWatts } from '@/features/lovelace/domain/lovelace-format.utils';
import { numberOf, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// Reading power for the energy cards: an entity to watts (W, kW, MW, mW; no unit means W), a node's power from one or several entities with its sign convention, and power
// from long term statistics when no power entity exists. Conventions of the whole energy family: solar positive = producing, grid positive = importing, battery positive =
// discharging, home and devices positive = consuming. `invert` flips what a sensor reports. Pure.

/** One signed power entity; `invert` negates what it reports. */
export type PowerRef = { entity: string; invert?: boolean };

/** Where one node's power comes from. */
export type PowerSource = {
  /** signed entities: their readings add up (two solar arrays, three phases) */ refs: PowerRef[];
  /** two non negative entities: `from` (grid import, battery discharge) minus `to` (grid export, battery charge) */ from?: string;
  to?: string;
  /** energy statistic ids whose latest 5 minute change gives power, used when no entity reads (`to`: the opposite direction) */ stats?: string[];
  statsTo?: string[];
  /** negate the final result */ invert?: boolean;
};

/** The watts a power entity reports; null when it is gone, not a number or not a power unit (a kWh sensor is not power). */
export function entityWatts(st: HassEntity | undefined): number | null {
  const n = numberOf(st);
  if (n === null || !st) return null;
  const unit = unitOf(st);
  if (unit === '') return n;
  return toWatts(n, unit);
}

/** The watts of a source: signed refs summed, else the from/to pair, else statistics. `getWatts` reads an entity id; `statWatts` the latest power of statistic ids. Null when nothing reads. */
export function readPower(
  src: PowerSource,
  getWatts: (id: string) => number | null,
  statWatts?: (ids: readonly string[]) => number | null,
): number | null {
  const sign = src.invert ? -1 : 1;
  const signed = src.refs.flatMap((r) => {
    const w = getWatts(r.entity);
    return w === null ? [] : [r.invert ? -w : w];
  });
  if (signed.length) return sign * signed.reduce((a, b) => a + b, 0);
  const from = src.from ? getWatts(src.from) : null;
  const to = src.to ? getWatts(src.to) : null;
  if (from !== null || to !== null) return sign * ((from ?? 0) - (to ?? 0));
  const sFrom = src.stats?.length ? (statWatts?.(src.stats) ?? null) : null;
  const sTo = src.statsTo?.length ? (statWatts?.(src.statsTo) ?? null) : null;
  if (sFrom !== null || sTo !== null) return sign * ((sFrom ?? 0) - (sTo ?? 0));
  return null;
}

/** Average power in watts of an energy change over a bucket: `change` in `unit` (kWh, Wh, MWh), `bucketMs` long. Null for a non energy unit or a bad bucket. */
export function wattsFromChange(change: number, unit: string, bucketMs: number): number | null {
  if (!Number.isFinite(change) || !(bucketMs > 0)) return null;
  const wh = unit.trim().toLowerCase();
  const factor =
    wh === 'wh'
      ? 1
      : wh === 'kwh' || wh === ''
        ? 1000
        : wh === 'mwh'
          ? 1e6
          : wh === 'gwh'
            ? 1e9
            : null;
  if (factor === null) return null;
  return Math.max(0, (change * factor) / (bucketMs / 3_600_000));
}

/** The power of the newest complete statistics bucket before `now`, in watts (rows: start time in ms and the change in that bucket). Null when there is none or it is older than `maxAgeMs`. */
export function latestChangeWatts(
  rows: readonly { t: number; v: number }[],
  unit: string,
  bucketMs: number,
  now: number,
  maxAgeMs = 3 * 3_600_000,
): number | null {
  let best: { t: number; v: number } | null = null;
  for (const r of rows) if (r.t + bucketMs <= now && (!best || r.t > best.t)) best = r;
  if (!best || now - best.t > maxAgeMs) return null;
  return wattsFromChange(best.v, unit, bucketMs);
}

/** Zero out noise: a reading with a magnitude under `idleW` is nothing. */
export const settle = (w: number, idleW: number): number => (Math.abs(w) < idleW ? 0 : w);
