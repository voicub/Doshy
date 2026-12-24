// What the "Import from Home Assistant" wizard shows and keeps, as pure functions so the component stays thin: which rows are ticked, the kind a row is changed to, the extra entities
// of a device (at most 12 in all), the order the devices are placed in, the racks to choose from, and the door contact worth offering. The wizard's own choices live in
// `WizardPicks`; `rack-import-preview.utils.ts` turns them into a placement. Names only: no state value is read.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { suggestDoorSensor, type DoorCandidate } from './rack-door.utils';
import { usedRows } from './rack-fit.utils';
import { gearDefOf } from './rack-geometry.utils';
import { linkedEntityIds, type ImportCandidate, type ImportPick } from './rack-import.utils';
import { KIND_ORDER } from './rack-import-kinds.constants';
import { gearName, uniqueNames } from './rack-names.utils';
import { racksOf } from './rack-ops.utils';
import { ROLE_GROUPS } from './rack-picker.utils';
import { entityRole, type EntityRole } from './rack-readout.utils';
import { MAX_GEAR_ENTITIES } from './rack.model';

/** What the owner chose for one device: ticked or not, another kind, the extra entities ticked beside the guessed ones. */
export type RowPick = { on: boolean; kind?: string; extras: string[] };
export type WizardPicks = Record<string, RowPick>;
export type PlaceMode = 'top' | 'order';

/** A scan with no ticks and no changes; high and medium guesses start ticked, a low guess, a device that is already in a rack and a machine that may be elsewhere never. */
export function defaultPicks(candidates: readonly ImportCandidate[]): WizardPicks {
  return Object.fromEntries(
    candidates.map((c) => [
      c.key,
      {
        on: !c.alreadyLinked && !c.elsewhere && c.confidence !== 'low',
        extras: [],
      } satisfies RowPick,
    ]),
  );
}

/** The scan again with the owner's choices kept for the devices that are still there. */
export function keepPicks(candidates: readonly ImportCandidate[], old: WizardPicks): WizardPicks {
  const fresh = defaultPicks(candidates);
  return Object.fromEntries(
    candidates.map((c) => {
      const was = old[c.key];
      const extras = (was?.extras ?? []).filter((id) => c.unlinked.includes(id));
      return [c.key, was && !c.alreadyLinked ? { ...was, extras } : fresh[c.key]];
    }),
  );
}

/** Devices the plan does not hold yet first (best guess first, as scanned), the ones already in a rack after them. */
export const rowsOf = (candidates: readonly ImportCandidate[]): ImportCandidate[] => [
  ...candidates.filter((c) => !c.alreadyLinked),
  ...candidates.filter((c) => c.alreadyLinked),
];

/** The kind a device will be mounted as. */
export const kindOf = (c: ImportCandidate, pick: RowPick | undefined): string =>
  pick?.kind ?? c.kind;

/** Height in U and width of the chosen kind (the guess keeps its own numbers). A vertical piece is 0U. */
export function sizeOf(
  c: ImportCandidate,
  pick: RowPick | undefined,
): Pick<ImportCandidate, 'u' | 'width'> {
  const gear = pick?.kind ? gearDefOf(pick.kind)?.gear : undefined;
  return gear ? { u: gear.u, width: gear.width } : { u: c.u, width: c.width };
}

/** The face a device is mounted on: a vertical strip is at the rear, the guess keeps its own face, another kind starts at the front. */
export function faceOf(
  c: ImportCandidate,
  pick: RowPick | undefined,
): 'front' | 'rear' | undefined {
  const kind = kindOf(c, pick);
  if (gearDefOf(kind)?.gear.u === 0) return 'rear';
  return kind === c.kind ? c.face : undefined;
}

/** The other entities of a device the owner may still add: not linked to any piece of the plan yet. */
export const offerable = (c: ImportCandidate, linked: ReadonlySet<string>): string[] =>
  c.unlinked.filter((id) => !linked.has(id));

/** How many more entities a device takes: 12 in all, the guessed ones and the ticked ones together. */
export const extrasLeft = (c: ImportCandidate, pick: RowPick | undefined): number =>
  Math.max(0, MAX_GEAR_ENTITIES - c.extras.length - (pick?.extras.length ?? 0));

/** Tick or untick one extra entity. Ticking past the limit changes nothing. */
export function toggleExtra(
  c: ImportCandidate,
  pick: RowPick | undefined,
  id: string,
  on: boolean,
): RowPick {
  const now: RowPick = pick ?? { on: false, extras: [] };
  if (!on) return { ...now, extras: now.extras.filter((e) => e !== id) };
  if (now.extras.includes(id) || extrasLeft(c, now) === 0 || !c.unlinked.includes(id)) return now;
  return { ...now, extras: [...now.extras, id] };
}

/** The entities that will be linked: the guessed ones, then the ticked ones, at most 12 besides the primary one. */
export const entitiesOf = (c: ImportCandidate, pick: RowPick | undefined): string[] =>
  [...c.extras, ...(pick?.extras ?? [])].slice(0, MAX_GEAR_ENTITIES);

const kindRank = (kind: string): number => {
  const i = KIND_ORDER.indexOf(kind);
  return i < 0 ? KIND_ORDER.length : i;
};

/** Every device the wizard can place, router and switches first, the UPS last (the kind decides, the scan order breaks a tie). */
export const topOrder = (candidates: readonly ImportCandidate[], picks: WizardPicks): string[] =>
  candidates
    .filter((c) => !c.alreadyLinked)
    .map((c, i) => ({ key: c.key, r: kindRank(kindOf(c, picks[c.key])), i }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.key);

/** The ticked devices in the order they are placed: by kind (`top`), or in the owner's own list (`order`, a device not in it goes last). */
export function placeOrder(
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
  mode: PlaceMode,
  manual: readonly string[],
): string[] {
  const top = topOrder(candidates, picks);
  const base =
    mode === 'top'
      ? top
      : [...manual.filter((k) => top.includes(k)), ...top.filter((k) => !manual.includes(k))];
  return base.filter((k) => picks[k]?.on);
}

/** One row up (-1) or down (1) in the owner's list, among the ticked devices; the same list at either end. */
export function moveKey(order: readonly string[], key: string, dir: -1 | 1): string[] {
  const at = order.indexOf(key);
  const to = at + dir;
  if (at < 0 || to < 0 || to >= order.length) return [...order];
  const next = [...order];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** The picks planImport takes: the ticked devices that are not in a rack yet, with the chosen kind and entities. */
export function toImportPicks(
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
): ImportPick[] {
  return candidates.flatMap((c): ImportPick[] => {
    const pick = picks[c.key];
    if (!pick?.on || c.alreadyLinked) return [];
    const { u, width } = sizeOf(c, pick);
    return [
      {
        key: c.key,
        ...(pick.kind ? { kind: pick.kind, u, width } : {}),
        entities: entitiesOf(c, pick),
      },
    ];
  });
}

// ---- what a role is called, and the chips of a device -----------------------------------------------------------------------------------------------

const ROLE_LABEL: Record<EntityRole, string> = {
  power: 'Power',
  temperature: 'Temperature',
  cpu: 'CPU',
  memory: 'Memory',
  disk: 'Disk',
  uptime: 'Uptime',
  port: 'Ports',
  poe: 'PoE',
  fan: 'Fan',
  battery: 'Battery',
  runtime: 'Runtime',
  load: 'Load',
  traffic: 'Traffic',
  state: 'Status',
  other: 'Other',
};

export type EntityChip = { id: string; name: string; role: string; primary: boolean };

type Known = Readonly<Record<string, HAState | undefined>>;

/** One entity with its name and what it measures, in plain words. */
export function chipOf(id: string, primary: boolean, states: Known): EntityChip {
  return {
    id,
    primary,
    name: states[id]?.attributes?.friendly_name?.trim() || id,
    role: ROLE_LABEL[entityRole(id, states[id])],
  };
}

/** The entities a device will be linked to, the primary one first, each with its role. */
export const chipsOf = (
  c: ImportCandidate,
  pick: RowPick | undefined,
  states: Known,
): EntityChip[] => [
  ...(c.primary ? [chipOf(c.primary, true, states)] : []),
  ...entitiesOf(c, pick).map((id) => chipOf(id, false, states)),
];

// ---- the kind picker ---------------------------------------------------------------------------------------------------------------------------------

export type KindOption = { kind: string; label: string };
export type KindGroup = { label: string; options: KindOption[] };

/** Every equipment kind of the catalog by what it is, with its height, for the kind chooser of a row. */
export function kindGroups(): KindGroup[] {
  const defs = Object.keys(CATALOG).flatMap((kind) => {
    const gear = gearDefOf(kind);
    return gear ? [{ kind, def: gear }] : [];
  });
  return ROLE_GROUPS.map((g) => ({
    label: g.label,
    options: defs
      .filter((d) => d.def.gear.role === g.role)
      .map((d) => ({
        kind: d.kind,
        label: `${d.def.label}, ${d.def.gear.u === 0 ? '0U' : `${d.def.gear.u}U`}`,
      })),
  })).filter((g) => g.options.length > 0);
}

// ---- the racks ---------------------------------------------------------------------------------------------------------------------------------------

export type RackChoice = { id: string; name: string; free: number; cap: number };

/** Every rack of the plan with its free rows, for the chooser. */
export function rackChoices(plan: Plan): RackChoice[] {
  const racks = racksOf(plan);
  const names = uniqueNames(racks);
  return racks.map((r) => {
    const { free, cap } = usedRows(r, plan.items);
    return { id: r.id, name: names.get(r.id) ?? gearName(r), free, cap };
  });
}

/** The rack to start on: the one asked for when it is still there, else the one with the most free rows. */
export function defaultRack(choices: readonly RackChoice[], asked?: string): string | undefined {
  if (asked && choices.some((r) => r.id === asked)) return asked;
  return [...choices].sort((a, b) => b.free - a.free)[0]?.id;
}

// ---- the door contact --------------------------------------------------------------------------------------------------------------------------------

export type DoorOffer = { entity: string; name: string };

/** A contact sensor whose name says it is the door of this rack ("Rack door", "Server cabinet door"), when the rack has none and no other rack already uses it. */
export function doorOffer(
  plan: Plan,
  rackId: string,
  states: Known,
  registry: HaRegistry | undefined,
): DoorOffer | null {
  const rack = racksOf(plan).find((r) => r.id === rackId);
  if (!rack || rack.rack?.door) return null;
  const taken = new Set([
    ...linkedEntityIds(plan),
    ...racksOf(plan).flatMap((r) =>
      [r.rack?.door, r.rack?.rearDoor].filter((d): d is string => !!d),
    ),
  ]);
  const regById = new Map((registry?.entities ?? []).map((e) => [e.id, e]));
  const areaName = (id: string | null | undefined): string | undefined =>
    id ? registry?.areas.find((a) => a.id === id)?.name : undefined;
  const pool: DoorCandidate[] = Object.values(states).flatMap((st): DoorCandidate[] => {
    if (
      !st ||
      !['binary_sensor', 'cover'].includes(domainOf(st.entity_id)) ||
      taken.has(st.entity_id)
    )
      return [];
    const reg = regById.get(st.entity_id);
    const device = reg?.deviceId ? registry?.devices.find((d) => d.id === reg.deviceId) : undefined;
    return [
      {
        entity_id: st.entity_id,
        name: st.attributes?.friendly_name,
        area: areaName(reg?.areaId ?? device?.areaId),
        device_class: st.attributes?.device_class,
      },
    ];
  });
  const best = suggestDoorSensor({ name: gearName(rack) }, pool);
  if (!best) return null;
  return {
    entity: best.entity_id,
    name: states[best.entity_id]?.attributes?.friendly_name?.trim() || best.entity_id,
  };
}
