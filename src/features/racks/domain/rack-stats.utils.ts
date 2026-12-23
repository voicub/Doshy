// What a rack adds up to: used and free U, power, heat, PoE, weight and what the UPS has left. Pure: the plan, the states and the catalog lookup come in as arguments.
// A reading that is missing, unavailable or unknown never counts and never throws; a device with no power reading falls back to the watts its kind declares and is counted as estimated.
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import {
  celsiusOf,
  linkedIds,
  minutesOf,
  numberOf,
  wattsOf,
  type States,
} from './rack-reading.utils';
import { entityRole } from './rack-readout.utils';
import type { EntityRole } from './rack-role-words.constants';

/** The catalog lookup (`(kind) => CATALOG[kind]`), passed in so the model stays free of the catalog and tests bring their own kinds. */
export type RackDef = Pick<Def, 'rack' | 'gear'>;
export type DefOf = (kind: string) => RackDef | undefined;

/** `measured` devices have a linked reading, `estimated` fall back to their declared watts, `unknown` have neither. */
export type PowerStat = { watts: number; measured: number; estimated: number; unknown: number };

export type UpsStat = {
  /** The plan item. */
  id: string;
  batteryPct?: number;
  loadPct?: number;
  loadW?: number;
  runtimeMin?: number;
  /** A linked runtime sensor, or the estimate from the declared battery energy and the load. */
  source?: 'sensor' | 'estimate';
};

export type RackStats = {
  /** Rack units the rack has. 0 when the rack is unknown. */
  capacity: number;
  usedU: number;
  freeU: number;
  /** Every mounted piece, 0U ones included. */
  devices: number;
  power: PowerStat;
  /** The biggest linked power reading of a UPS or PDU (what the whole rack draws at the wall), when one is linked. It is not part of `power`: it would count the rack twice. */
  feedW?: number;
  /** BTU per hour the rack gives off (its watts all turn into heat). */
  btuh: number;
  maxTempC?: number;
  /** The entity with the highest temperature. */
  hottest?: string;
  /** PoE watts the linked PoE sensors say are used, and the budget the switches declare. */
  poeUsedW?: number;
  poeBudgetW: number;
  /** Declared weight of the equipment in kg; undefined when no piece declares one. */
  kg?: number;
  maxKg?: number;
  /** Share of `maxKg` used, 0..100 and over. */
  kgPct?: number;
  ups: UpsStat[];
};

export const BTU_PER_WATT = 3.412;
/** Real packs lose some energy in the inverter and age: 90 percent of the label is what counts. */
export const UPS_EFFICIENCY = 0.9;

/** Minutes a UPS of `wh` watt hours lasts at `loadW`; undefined for a missing or non-positive number. */
export function upsRuntimeMin(wh: number, loadW: number): number | undefined {
  if (!Number.isFinite(wh) || !Number.isFinite(loadW) || wh <= 0 || loadW <= 0) return undefined;
  return ((wh * UPS_EFFICIENCY) / loadW) * 60;
}

const round = (n: number, d = 0): number => Math.round(n * 10 ** d) / 10 ** d;
const FEEDERS = ['ups', 'pdu'];

type Entry = { id: string; role: EntityRole; value: number };

/** The numeric entries of one role among a piece's linked entities, in link order. */
function readingsOf(item: Item, states: States, role: EntityRole): Entry[] {
  const out: Entry[] = [];
  for (const id of linkedIds(item)) {
    const st = states[id];
    if (!st || entityRole(id, st) !== role) continue;
    const value =
      role === 'power' || role === 'poe'
        ? wattsOf(st)
        : role === 'temperature'
          ? celsiusOf(st)
          : role === 'runtime'
            ? minutesOf(st)
            : numberOf(st);
    if (value !== undefined) out.push({ id, role, value });
  }
  return out;
}

/** The rows a piece takes. A half width piece shares its rows with its neighbour, so rows are counted once. */
function rowsOf(item: Item, u: number, capacity: number): number[] {
  const low = item.mount?.u ?? 0;
  if (low < 1 || u < 1) return [];
  return Array.from({ length: u }, (_, i) => low + i).filter((r) => r <= capacity);
}

function upsOf(
  item: Item,
  spec: NonNullable<Def['gear']>,
  states: States,
  rackLoadW: number,
): UpsStat {
  const battery = readingsOf(item, states, 'battery')[0]?.value;
  const loadSensor = readingsOf(item, states, 'load')[0]?.value;
  const own = readingsOf(item, states, 'power')[0]?.value;
  const rating = spec.watts;
  const loadW =
    own ??
    (loadSensor !== undefined && rating ? (loadSensor * rating) / 100 : undefined) ??
    (rackLoadW > 0 ? rackLoadW : undefined);
  const loadPct =
    loadSensor ?? (loadW !== undefined && rating ? (loadW / rating) * 100 : undefined);
  const sensor = readingsOf(item, states, 'runtime')[0]?.value;
  // what is left in the pack, not the label: a pack at 30 percent does not last as long as a full one
  const left =
    spec.wh !== undefined
      ? spec.wh * (battery === undefined ? 1 : Math.min(100, Math.max(0, battery)) / 100)
      : undefined;
  const estimate =
    left !== undefined && loadW !== undefined ? upsRuntimeMin(left, loadW) : undefined;
  const runtimeMin = sensor ?? estimate;
  return {
    id: item.id,
    ...(battery !== undefined ? { batteryPct: round(battery, 1) } : {}),
    ...(loadPct !== undefined ? { loadPct: round(loadPct, 1) } : {}),
    ...(loadW !== undefined ? { loadW: round(loadW) } : {}),
    ...(runtimeMin !== undefined
      ? {
          runtimeMin: round(runtimeMin, 1),
          source: sensor !== undefined ? ('sensor' as const) : ('estimate' as const),
        }
      : {}),
  };
}

/**
 * The totals of one rack. The first linked power reading of a piece is its draw (a total and its parts never add twice). A UPS or a PDU passes the others' power on, so
 * its own reading is `feedW`, not part of `power`.
 */
export function rackStats(
  plan: Pick<Plan, 'items'>,
  rackId: string,
  states: States,
  defOf: DefOf,
): RackStats {
  const rack = plan.items.find((i) => i.id === rackId);
  const rackDef = rack ? defOf(rack.kind)?.rack : undefined;
  const capacity = rackDef?.u ?? 0;
  const mounted = plan.items
    .filter((i) => i.mount?.rack === rackId)
    .map((item) => ({ item, spec: defOf(item.kind)?.gear }));

  const used = new Set<number>();
  const power: PowerStat = { watts: 0, measured: 0, estimated: 0, unknown: 0 };
  let feedW: number | undefined;
  let hottest: { id: string; c: number } | undefined;
  let poeUsedW: number | undefined;
  let poeBudgetW = 0;
  let kg: number | undefined;

  for (const { item, spec } of mounted) {
    if (spec) for (const r of rowsOf(item, spec.u, capacity)) used.add(r);
    poeBudgetW += spec?.poe ?? 0;
    if (spec?.kg !== undefined && Number.isFinite(spec.kg)) kg = (kg ?? 0) + spec.kg;
    for (const t of readingsOf(item, states, 'temperature'))
      if (!hottest || t.value > hottest.c) hottest = { id: t.id, c: t.value };
    const poe = readingsOf(item, states, 'poe')[0];
    if (poe) poeUsedW = (poeUsedW ?? 0) + poe.value;

    const draw = readingsOf(item, states, 'power')[0];
    if (spec && FEEDERS.includes(spec.role)) {
      if (draw) feedW = Math.max(feedW ?? 0, draw.value);
    } else if (draw) {
      power.watts += draw.value;
      power.measured += 1;
    } else if (spec?.watts !== undefined && Number.isFinite(spec.watts)) {
      power.watts += spec.watts;
      power.estimated += 1;
    } else power.unknown += 1;
  }

  const watts = round(power.watts);
  const maxKg = rackDef?.maxKg;
  return {
    capacity,
    usedU: used.size,
    freeU: Math.max(0, capacity - used.size),
    devices: mounted.length,
    power: { ...power, watts },
    ...(feedW !== undefined ? { feedW: round(feedW) } : {}),
    btuh: round(watts * BTU_PER_WATT),
    ...(hottest ? { maxTempC: round(hottest.c, 1), hottest: hottest.id } : {}),
    ...(poeUsedW !== undefined ? { poeUsedW: round(poeUsedW) } : {}),
    poeBudgetW,
    ...(kg !== undefined ? { kg: round(kg, 1) } : {}),
    ...(maxKg !== undefined ? { maxKg } : {}),
    ...(kg !== undefined && maxKg ? { kgPct: round((kg / maxKg) * 100, 1) } : {}),
    ups: mounted.flatMap(({ item, spec }) =>
      spec?.role === 'ups' ? [upsOf(item, spec, states, watts)] : [],
    ),
  };
}
