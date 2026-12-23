// What the panel header says about a rack, as flat facts (so a store selector can compare them shallowly) and as the one calm line a screen reader gets. Pure.
import { spanText } from './rack-reading.utils';
import type { RackStats } from './rack-stats.utils';

export type HeaderFacts = {
  capacity: number;
  usedU: number;
  devices: number;
  /** Total draw in watts, 0 when nothing says. */
  watts: number;
  /** Every figure behind `watts` is a measured reading, a declared (estimated) one, or both. */
  wattsFrom: 'none' | 'measured' | 'estimated' | 'mixed';
  maxTempC: number | null;
  poeUsedW: number | null;
  poeBudgetW: number;
  kg: number | null;
  maxKg: number | null;
  upsRuntimeMin: number | null;
};

const round = (n: number): number => Math.round(n);

export function headerFacts(s: RackStats): HeaderFacts {
  const { measured, estimated, watts } = s.power;
  const runtime = s.ups.find((u) => u.runtimeMin !== undefined)?.runtimeMin;
  return {
    capacity: s.capacity,
    usedU: s.usedU,
    devices: s.devices,
    watts: round(watts),
    wattsFrom:
      measured && estimated ? 'mixed' : measured ? 'measured' : estimated ? 'estimated' : 'none',
    maxTempC: s.maxTempC === undefined ? null : round(s.maxTempC),
    poeUsedW: s.poeUsedW === undefined ? null : round(s.poeUsedW),
    poeBudgetW: round(s.poeBudgetW),
    kg: s.kg === undefined ? null : round(s.kg),
    maxKg: s.maxKg === undefined ? null : round(s.maxKg),
    upsRuntimeMin: runtime === undefined ? null : round(runtime),
  };
}

/** `23 of 42U used, 410 W, 31 C max`. A draw that is not measured says so: `410 W estimated`, `410 W partly estimated`. */
export function capacityLine(f: HeaderFacts): string {
  const parts = [`${f.usedU} of ${f.capacity}U used`];
  if (f.wattsFrom !== 'none') {
    const note =
      f.wattsFrom === 'estimated'
        ? ' estimated'
        : f.wattsFrom === 'mixed'
          ? ' partly estimated'
          : '';
    parts.push(`${f.watts} W${note}`);
  }
  if (f.maxTempC !== null) parts.push(`${f.maxTempC} C max`);
  return parts.join(', ');
}

/** The smaller facts under the main line: PoE, weight against the load rating, how long the UPS lasts. */
export function extraFacts(f: HeaderFacts): { label: string; text: string }[] {
  const out: { label: string; text: string }[] = [];
  if (f.poeBudgetW > 0)
    out.push({
      label: 'PoE',
      text: f.poeUsedW === null ? `${f.poeBudgetW} W budget` : `${f.poeUsedW} of ${f.poeBudgetW} W`,
    });
  if (f.kg !== null)
    out.push({ label: 'Weight', text: f.maxKg ? `${f.kg} of ${f.maxKg} kg` : `${f.kg} kg` });
  if (f.upsRuntimeMin !== null)
    out.push({ label: 'UPS', text: `${spanText(f.upsRuntimeMin * 60_000)} left` });
  return out;
}
