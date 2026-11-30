import {
  celsiusOf,
  toUnitTemp,
  toWattHours,
  toWatts,
} from '@/features/lovelace/domain/lovelace-format.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import type { AxisChoice, AxisId } from '@/features/lovelace/domain/lovelace-chart-model.utils';

// Units for the chart: converting a reading to the unit the person asked for (W and kW, Wh and kWh, Celsius and Fahrenheit) and sharing axes between series with the same unit.

const TEMP = /^\s*°?\s*[CF]\s*$/i;
const isTemp = (u: string): boolean => TEMP.test(u);

/** A reading in `from` expressed in `to`, or null when the two cannot be converted into each other. Equal units pass through. */
export function convertUnit(v: number, from: string, to: string): number | null {
  if (!to || from === to) return v;
  if (!from) return null;
  if (isTemp(from) && isTemp(to)) return toUnitTemp(celsiusOf(v, from), to);
  const w = toWatts(v, from);
  const wTo = toWatts(1, to);
  if (w !== null && wTo !== null) return w / wTo;
  const wh = toWattHours(v, from);
  const whTo = toWattHours(1, to);
  if (wh !== null && whTo !== null) return wh / whTo;
  return null;
}

/** The points converted; unchanged when the units match or cannot be converted (the second value says whether the conversion was possible). */
export function convertPoints(
  pts: readonly SeriesPoint[],
  from: string,
  to: string | undefined,
): { points: SeriesPoint[]; ok: boolean; unit: string } {
  if (!to || to === from) return { points: pts.slice(), ok: true, unit: from };
  if (convertUnit(1, from, to) === null) return { points: pts.slice(), ok: false, unit: from };
  return {
    points: pts.map((p) => ({ t: p.t, v: convertUnit(p.v, from, to) ?? p.v })),
    ok: true,
    unit: to,
  };
}

export type AxisAssignment = {
  /** the axis of each series key, null when it has none (a third unit) */ axis: Record<
    string,
    AxisId | null
  >;
  units: Partial<Record<AxisId, string>>;
  /** series that could not get an axis: another unit is already on both */ skipped: string[];
  /** axes that carry more than one unit because the config said so */ mixed: AxisId[];
};

type AxisInput = { key: string; axis: AxisChoice; unit: string };

/**
 * Series with the same unit share an axis. Explicit `left` and `right` are kept. `auto` series join the left axis when their unit is the left one (or the left is empty), else the
 * right, else they have no axis (the card says so). Unitless series count as a unit of their own.
 */
export function assignAxes(series: readonly AxisInput[]): AxisAssignment {
  const units: Partial<Record<AxisId, string>> = {};
  const used = new Set<string>();
  const mixedAxes = new Set<AxisId>();
  const axis: Record<string, AxisId | null> = {};
  for (const s of series) {
    if (s.axis === 'auto') continue;
    axis[s.key] = s.axis;
    if (units[s.axis] === undefined) units[s.axis] = s.unit;
    else if (units[s.axis] !== s.unit) mixedAxes.add(s.axis);
    used.add(s.key);
  }
  const skipped: string[] = [];
  for (const s of series) {
    if (used.has(s.key)) continue;
    if (units.left === undefined || units.left === s.unit) {
      units.left = s.unit;
      axis[s.key] = 'left';
    } else if (units.right === undefined || units.right === s.unit) {
      units.right = s.unit;
      axis[s.key] = 'right';
    } else {
      axis[s.key] = null;
      skipped.push(s.key);
    }
  }
  return { axis, units, skipped, mixed: [...mixedAxes] };
}
