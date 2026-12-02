// Live load of a circuit and the warnings built on it, plus circuit names suggested from the power sensors Home Assistant already has. Pure.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { circuitsOf, ratedWatts, itemsOn } from './circuits.utils';
import { LIMITS, type Circuit } from './infra.model';

/** A load above this share of the rating is flagged "high" (breakers should not run hot for hours). */
export const HIGH_SHARE = 0.8;

export type LoadStatus = 'unknown' | 'ok' | 'high' | 'over';
export type Load = {
  /** Watts now; undefined when the circuit has no power sensor or it reads unavailable. */
  watts?: number;
  /** watts / rated watts. */
  share?: number;
  status: LoadStatus;
};

/** The number of a power sensor in watts: kW is converted, anything that is not a finite number (unavailable, unknown) is undefined. */
export function wattsOf(st: HAState | undefined): number | undefined {
  if (!st) return undefined;
  const n = Number(st.state);
  if (st.state.trim() === '' || !Number.isFinite(n)) return undefined;
  const unit = st.attributes.unit_of_measurement;
  if (unit === 'kW') return n * 1000;
  if (unit === 'MW') return n * 1e6;
  return unit === undefined || unit === 'W' ? n : undefined;
}

export function loadOf(c: Circuit, states: Record<string, HAState>): Load {
  const watts = c.entity ? wattsOf(states[c.entity]) : undefined;
  if (watts === undefined) return { status: 'unknown' };
  const share = Math.max(0, watts) / ratedWatts(c);
  return { watts, share, status: share > 1 ? 'over' : share >= HIGH_SHARE ? 'high' : 'ok' };
}

/** Green below the high mark, amber up to the rating, red beyond. Data colours: they stay literal. */
export function loadColor(l: Load, fallback: string): string {
  return l.status === 'over'
    ? '#ff3b2e'
    : l.status === 'high'
      ? '#ffb02e'
      : l.status === 'ok'
        ? '#4fd16a'
        : fallback;
}

export type CircuitRow = {
  circuit: Circuit;
  index: number;
  items: number;
  load: Load;
};

/** One row per circuit for the circuit map panel. */
export function circuitRows(plan: Plan, states: Record<string, HAState>): CircuitRow[] {
  return circuitsOf(plan).map((circuit, index) => ({
    circuit,
    index,
    items: itemsOn(plan, circuit.id).length,
    load: loadOf(circuit, states),
  }));
}

/** Total watts over the circuits that have a sensor, and how many have none (so the total is never presented as the whole house). */
export function totalLoad(rows: readonly CircuitRow[]): {
  watts: number;
  measured: number;
  unmeasured: number;
} {
  let watts = 0;
  let measured = 0;
  for (const r of rows)
    if (r.load.watts !== undefined) {
      watts += Math.max(0, r.load.watts);
      measured++;
    }
  return { watts, measured, unmeasured: rows.length - measured };
}

// ---- import from Home Assistant -----------------------------------------------------------------------------------------------------------------------

export type CircuitSuggestion = { entity: string; name: string; watts?: number };

/** Sensors whose name says "this is one breaker": circuit, breaker, channel 3, fuse, MCB, phase, line 2. */
const BREAKER_WORDS =
  /\b(circuit|breaker|channel|ch\s?\d+|fuse|mcb|rcbo|phase|line\s?\d+|group)\b|(?:^|_)(circuit|breaker|channel|ch\d+|fuse|mcb|phase)(?:_|$)/i;

const cleanName = (raw: string): string =>
  raw
    .replace(/\b(power|current power|consumption|active power|watts?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LIMITS.name);

/**
 * Power sensors that look like one breaker each (an energy monitor with channels: Emporia Vue, Shelly EM, IotaWatt, a smart consumer unit), not yet on a circuit of the plan.
 * A guess from names and units: the owner confirms before anything is added.
 */
export function suggestCircuits(
  plan: Pick<Plan, 'infra'>,
  states: Record<string, HAState>,
): CircuitSuggestion[] {
  const used = new Set(circuitsOf(plan).map((c) => c.entity));
  const out: CircuitSuggestion[] = [];
  for (const st of Object.values(states)) {
    if (!st.entity_id.startsWith('sensor.') || used.has(st.entity_id)) continue;
    const a = st.attributes;
    const power =
      a.device_class === 'power' || a.unit_of_measurement === 'W' || a.unit_of_measurement === 'kW';
    const label = a.friendly_name ?? st.entity_id;
    if (!power || !(BREAKER_WORDS.test(label) || BREAKER_WORDS.test(st.entity_id))) continue;
    const watts = wattsOf(st);
    out.push({
      entity: st.entity_id,
      name: cleanName(label) || label.slice(0, LIMITS.name),
      ...(watts !== undefined ? { watts } : {}),
    });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name)).slice(0, LIMITS.circuits);
}
