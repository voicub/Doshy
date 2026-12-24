// "Import from Home Assistant", the pure core: turns the entities and the registry into rack equipment candidates (`buildCandidates`) and the chosen candidates into placements
// in a rack (`planImport`). The guesses are one table, rack-import-table.constants.ts (`IMPORT_RULES_TEXT` lists them as plain sentences). Re-runnable and deterministic: what the plan
// already links is skipped, so a second run adds nothing. Names only: no state value is read into, logged by, or returned from here.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { candidateOf, RANK, type ImportCandidate } from './rack-import-candidate.utils';
import { groupEntities } from './rack-import-group.utils';
import { KIND_ORDER } from './rack-import-kinds.constants';
import { splitGuests, withGuests } from './rack-import-virtual.utils';
import { MAX_GEAR_ENTITIES, MAX_LABEL, type RackWidth } from './rack.model';

export type { ImportCandidate } from './rack-import-candidate.utils';

/** Every entity id a plan item links, as a set (what "already linked" means). */
export const linkedEntityIds = (plan: Pick<Plan, 'items'>): Set<string> =>
  new Set(
    plan.items.flatMap((i) => [i.entity, ...(i.entities ?? [])].filter((id): id is string => !!id)),
  );

/**
 * The rack equipment Home Assistant seems to hold, best guess first (high confidence before low, then by name). `states` is `/api/ha/states`, `registry` is `/api/ha/registry`
 * (undefined or without devices: entities group by id stem). A group no row of the table fits is not offered; virtual machines are not equipment, they are named under their host.
 */
export function buildCandidates(
  states: readonly HAState[],
  registry: HaRegistry | undefined,
  linked: ReadonlySet<string> = new Set(),
): ImportCandidate[] {
  const split = splitGuests(groupEntities(states, registry), registry);
  return withGuests(
    split.rest.flatMap((g) => candidateOf(g, registry, linked) ?? []),
    split,
  ).sort(
    (a, b) =>
      RANK[b.confidence] - RANK[a.confidence] ||
      a.name.localeCompare(b.name) ||
      a.key.localeCompare(b.key),
  );
}

/** What the owner chose for one candidate: the key, and optionally another kind (with its height and width), another label or another entity set (only ids the candidate offered are kept). */
export type ImportPick = {
  key: string;
  kind?: string;
  u?: number;
  width?: RackWidth;
  name?: string;
  primary?: string;
  entities?: readonly string[];
};

export type Placement = {
  key: string;
  kind: string;
  /** The lowest U it takes (what `Item.mount.u` gets); 0 for a vertical PDU. */
  u: number;
  /** Its height in U. */
  size: number;
  width: RackWidth;
  slot?: 0 | 1;
  face?: 'front' | 'rear';
  entity?: string;
  entities: string[];
  label: string;
};

/**
 * The lead's fit: the free spot for a piece of `size` U and `width` (null when none). `placed` is what this run already placed, so a pure `firstFree` can leave it out
 * of the free space; a closure that tracks the placements itself may ignore it.
 */
export type FirstFree = (
  size: number,
  width: RackWidth,
  placed: readonly Placement[],
) => { u: number; slot?: 0 | 1 } | null;

export type ImportPlan = { placements: Placement[]; skipped: { key: string; why: string }[] };

const rankOf = (kind: string): number => {
  const i = KIND_ORDER.indexOf(kind);
  return i < 0 ? KIND_ORDER.length : i;
};

/**
 * Places the picked candidates into the free U of a rack, top down: in `order` (candidate keys) when given, else by kind (router and switches at the top, the UPS at the bottom).
 * A candidate whose entities the plan already links, one picked twice, or one that does not fit is skipped with a plain reason; nothing existing is touched.
 */
export function planImport(
  plan: Pick<Plan, 'items'>,
  candidates: readonly ImportCandidate[],
  picks: readonly ImportPick[],
  firstFree: FirstFree,
  order?: readonly string[],
): ImportPlan {
  const byKey = new Map(candidates.map((c) => [c.key, c]));
  const linked = linkedEntityIds(plan);
  const rank = (p: ImportPick): number => {
    if (order) {
      const i = order.indexOf(p.key);
      return i < 0 ? order.length : i;
    }
    const c = byKey.get(p.key);
    return rankOf(p.kind ?? c?.kind ?? '');
  };
  const sorted = picks.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i);

  const placements: Placement[] = [];
  const skipped: ImportPlan['skipped'] = [];
  const seen = new Set<string>();
  for (const { p } of sorted) {
    const c = byKey.get(p.key);
    if (!c) {
      skipped.push({ key: p.key, why: 'It is not in the list from the last scan.' });
      continue;
    }
    if (seen.has(p.key)) {
      skipped.push({ key: p.key, why: 'It was picked twice.' });
      continue;
    }
    seen.add(p.key);
    const offered = new Set(
      [c.primary, ...c.extras, ...c.unlinked].filter((id): id is string => !!id),
    );
    const entity = p.primary && offered.has(p.primary) ? p.primary : c.primary;
    const entities = [
      ...new Set((p.entities ?? c.extras).filter((id) => offered.has(id) && id !== entity)),
    ].slice(0, MAX_GEAR_ENTITIES);
    if (c.alreadyLinked || [entity, ...entities].some((id) => !!id && linked.has(id))) {
      skipped.push({ key: c.key, why: 'It is already linked to a piece in your plan.' });
      continue;
    }
    const size = p.u ?? c.u;
    const width = p.width ?? c.width;
    const spot = firstFree(size, width, placements);
    if (!spot) {
      skipped.push({ key: c.key, why: `There is no free space for ${size}U in this rack.` });
      continue;
    }
    for (const id of [entity, ...entities]) if (id) linked.add(id);
    placements.push({
      key: c.key,
      kind: p.kind ?? c.kind,
      u: spot.u,
      size,
      width,
      ...(spot.slot !== undefined ? { slot: spot.slot } : {}),
      ...(c.face ? { face: c.face } : {}),
      ...(entity ? { entity } : {}),
      entities,
      label: (p.name?.trim() || c.name).slice(0, MAX_LABEL),
    });
  }
  return { placements, skipped };
}
