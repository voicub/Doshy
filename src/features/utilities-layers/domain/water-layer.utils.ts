// The Water layer's rows: the valves and their state, the leak sensors and what each one drills down to, and which fixtures a valve serves. The trace itself, the valve
// suggestion and the confirmed close live in src/features/utilities (nothing here sends anything). Pure.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import {
  VALVE_LABEL,
  valveInfo,
  type UtilityKind,
} from '@/features/utilities/domain/utilities.utils';
import {
  suggestShutoff,
  valveState,
  type ShutoffTarget,
  type Suggestion,
  type ValveState,
} from '@/features/utilities/domain/utilities-shutoff.utils';
import { roomOfItem } from './circuits.utils';

export type ValveRow = {
  itemId: string;
  kind: string;
  label: string;
  entity?: string;
  state: ValveState;
  level: string;
  x: number;
  y: number;
  room?: string;
  medium: 'water' | 'gas';
};

/** Valves that can stop a supply (meters only read). */
export function valveRows(plan: Plan, states: Record<string, HAState>): ValveRow[] {
  return plan.items.flatMap((i) => {
    const info = valveInfo(i.kind);
    if (!info || info.role === 'meter') return [];
    return [
      {
        itemId: i.id,
        kind: i.kind,
        label: VALVE_LABEL[i.kind] ?? 'valve',
        ...(i.entity ? { entity: i.entity } : {}),
        state: valveState(i.entity, states),
        level: levelIdOf(plan, i),
        x: i.x,
        y: i.y,
        ...(roomOfItem(plan, i) ? { room: roomOfItem(plan, i)?.name } : {}),
        medium: info.medium,
      },
    ];
  });
}

export type LeakRow = {
  itemId: string;
  entity: string;
  name: string;
  room?: string;
  level: string;
  x: number;
  y: number;
  /** on = wet. Unavailable and unknown sensors are `unknown`, never "dry". */
  wet: 'wet' | 'dry' | 'unknown';
};

/** Water-leak sensors on the plan: a binary_sensor with device class moisture. */
export function leakRows(plan: Plan, states: Record<string, HAState>): LeakRow[] {
  return plan.items.flatMap((i) => {
    const st = i.entity ? states[i.entity] : undefined;
    if (
      !i.entity ||
      !st ||
      !i.entity.startsWith('binary_sensor.') ||
      st.attributes.device_class !== 'moisture'
    )
      return [];
    return [
      {
        itemId: i.id,
        entity: i.entity,
        name: st.attributes.friendly_name ?? i.entity,
        ...(roomOfItem(plan, i) ? { room: roomOfItem(plan, i)?.name } : {}),
        level: levelIdOf(plan, i),
        x: i.x,
        y: i.y,
        wet: st.state === 'on' ? 'wet' : st.state === 'off' ? 'dry' : 'unknown',
      },
    ];
  });
}

/** The question the shut-off dialog is opened with for one sensor. */
export const leakTarget = (row: Pick<LeakRow, 'itemId' | 'entity'>): ShutoffTarget => ({
  medium: 'water',
  alert: 'leak',
  itemId: row.itemId,
  entity: row.entity,
});

/** The drill-down for a sensor: the valve to close, the others that also work, the pipe pieces to highlight. Null when no pipes are drawn near it. */
export const drillDown = (
  plan: Plan,
  states: Record<string, HAState>,
  row: Pick<LeakRow, 'itemId' | 'entity'>,
): Suggestion | null => suggestShutoff(plan, states, leakTarget(row));

const FIXTURE =
  /\b(sink|toilet|wc|washbasin|basin|shower|bath ?tub|bathtub|washer|washing machine|dishwasher|boiler|water heater)\b/i;
const NOT_FIXTURE = /^(it_|dc_rug|bird_)/;

/** A piece that takes water from a pipe: a sink, WC, shower, bath, washing machine, dishwasher or boiler. */
export const isFixture = (kind: string): boolean =>
  !NOT_FIXTURE.test(kind) && FIXTURE.test(CATALOG[kind]?.label ?? '');

export type Served = { valve: string; fixtures: string[] };

/**
 * Which fixtures each valve cuts off: for every fixture, the valve the trace says closes its supply. A fixture with no drawn pipe near it is in `unserved`
 * ("draw the pipe to it to know"). Rough by construction: it is only as good as the drawn pipes.
 */
export function servedBy(
  plan: Plan,
  states: Record<string, HAState>,
): { served: Served[]; unserved: string[] } {
  const by = new Map<string, string[]>();
  const unserved: string[] = [];
  for (const i of plan.items) {
    if (!isFixture(i.kind)) continue;
    const s = suggestShutoff(plan, states, { medium: 'water', itemId: i.id });
    const valve = s?.close[0]?.itemId;
    const name = CATALOG[i.kind]?.label ?? i.kind;
    if (!valve) unserved.push(name);
    else by.set(valve, [...(by.get(valve) ?? []), name]);
  }
  return { served: [...by].map(([valve, fixtures]) => ({ valve, fixtures })), unserved };
}

/** Metres of drawn pipe per kind (drawn length: elevation changes and fittings are not counted), longest first. */
export function pipeLengths(
  plan: Pick<Plan, 'utilities'>,
): { kind: UtilityKind; metres: number }[] {
  const by = new Map<UtilityKind, number>();
  for (const l of plan.utilities ?? [])
    by.set(
      l.kind,
      (by.get(l.kind) ?? 0) +
        l.pts.reduce(
          (s, p, i) => (i ? s + Math.hypot(p.x - l.pts[i - 1].x, p.y - l.pts[i - 1].y) : 0),
          0,
        ),
    );
  return [...by]
    .map(([kind, m]) => ({ kind, metres: Math.round(m * 10) / 10 }))
    .sort((a, b) => b.metres - a.metres);
}
