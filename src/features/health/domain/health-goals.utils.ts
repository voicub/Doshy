// Goals are stored in base units (steps, metres, kcal, minutes, hours, ml) and typed in the unit a person thinks in (km or miles, hours of sleep, litres): this converts both ways. Pure.
import type { MetricId, UnitSystem } from './health.model';

type Input = { unit: string; per: number };

const FIXED: Partial<Record<MetricId, Input>> = {
  steps: { unit: 'steps', per: 1 },
  floors: { unit: 'floors', per: 1 },
  exercise: { unit: 'min', per: 1 },
  active_energy: { unit: 'kcal', per: 1 },
  stand_hours: { unit: 'h', per: 1 },
  sleep: { unit: 'h', per: 60 },
};

const BY_SYSTEM: Partial<Record<MetricId, Record<UnitSystem, Input>>> = {
  distance: { metric: { unit: 'km', per: 1000 }, imperial: { unit: 'mi', per: 1609.344 } },
  water: { metric: { unit: 'L', per: 1000 }, imperial: { unit: 'fl oz', per: 29.5735 } },
};

/** The unit a goal is typed in and how many base units one of it is; undefined for a metric without a goal. */
export const goalInput = (metric: MetricId, system: UnitSystem): Input | undefined =>
  FIXED[metric] ?? BY_SYSTEM[metric]?.[system];

/** A goal in base units as the number to show in its field, rounded to what a person types (two decimals at most). */
export function goalToInput(metric: MetricId, base: number, system: UnitSystem): number {
  const i = goalInput(metric, system);
  return i ? Math.round((base / i.per) * 100) / 100 : base;
}

/** What was typed, in base units; null for nothing or a number that is not a positive amount. */
export function goalFromInput(metric: MetricId, typed: string, system: UnitSystem): number | null {
  const i = goalInput(metric, system);
  const n = Number(typed.replace(',', '.'));
  return i && typed.trim() !== '' && Number.isFinite(n) && n > 0 ? n * i.per : null;
}
