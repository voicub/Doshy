// "Update what is already in a rack": the pieces an older import (or the owner) mounted keep their place and kind, and take the name and the Home Assistant links of the current
// scan. A piece matches a candidate when it links one of the candidate's entities, or when it links nothing at all and is the only piece of that kind with nothing to say (the
// candidate is then not proposed again). Only what is plainly the guess is replaced: a label the owner wrote, and entities outside the candidate, stay. Pure.
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import type { ImportCandidate } from './rack-import-candidate.utils';
import { MAX_GEAR_ENTITIES, MAX_LABEL, MAX_SERVICES, type ServiceSpec } from './rack.model';

export type Refresh = {
  plan: Plan;
  /** The mounted pieces that changed, by their new label. */
  changed: string[];
  /** Candidates that an unlinked piece of the plan already stands for (do not propose them again). */
  adopted: Set<string>;
};

const idsOf = (c: ImportCandidate): Set<string> =>
  new Set([c.primary, ...c.extras, ...c.unlinked].filter((id): id is string => !!id));
const linksOf = (i: Item): string[] =>
  [i.entity, ...(i.entities ?? [])].filter((id): id is string => !!id);
const bare = (i: Item): boolean => !!i.mount && linksOf(i).length === 0;

/** The piece a candidate stands for, if any: by shared entity, else by being the lone bare piece of its kind (and the lone candidate of that kind). */
function matchOf(
  plan: Plan,
  c: ImportCandidate,
  all: readonly ImportCandidate[],
): Item | undefined {
  const mine = idsOf(c);
  const linked = plan.items.filter((i) => i.mount && linksOf(i).some((id) => mine.has(id)));
  if (linked.length === 1) return linked[0];
  if (linked.length > 1) return undefined;
  const bareOfKind = plan.items.filter((i) => bare(i) && i.kind === c.kind);
  const rivals = all.filter((x) => !x.alreadyLinked && x.kind === c.kind);
  return bareOfKind.length === 1 && rivals.length === 1 ? bareOfKind[0] : undefined;
}

/** The services of a piece plus the ones of the scan it does not have yet (by label); the owner's own services and notes stay, a service with no status entity takes the scan's. */
function mergedServices(
  have: readonly ServiceSpec[] | undefined,
  scan: readonly ServiceSpec[] | undefined,
): ServiceSpec[] | undefined {
  if (!scan?.length) return have ? [...have] : undefined;
  const out = (have ?? []).map((s) => {
    const found = scan.find((x) => x.label.toLowerCase() === s.label.toLowerCase());
    return found?.entity && !s.entity
      ? { ...s, entity: found.entity, ...(found.entities ? { entities: found.entities } : {}) }
      : s;
  });
  const names = new Set(out.map((s) => s.label.toLowerCase()));
  for (const s of scan) if (!names.has(s.label.toLowerCase())) out.push(s);
  return out.slice(0, MAX_SERVICES);
}

/** The piece with the candidate's name and links; the same object when nothing changes. */
function refreshed(item: Item, c: ImportCandidate): Item {
  const mine = idsOf(c);
  const label = item.gear?.label?.trim();
  const newLabel =
    !label || label === c.was || label === c.name ? c.name.slice(0, MAX_LABEL) : label;
  const oldPrimary = item.entity;
  const entity = !oldPrimary || mine.has(oldPrimary) ? c.primary : oldPrimary;
  const own = linksOf(item).filter((id) => !mine.has(id) && id !== entity);
  const entities = [...new Set([...c.extras.filter((id) => id !== entity), ...own])].slice(
    0,
    MAX_GEAR_ENTITIES,
  );
  const services = mergedServices(item.services, c.services);
  const same =
    JSON.stringify(services) === JSON.stringify(item.services) &&
    newLabel === item.gear?.label &&
    entity === item.entity &&
    entities.length === (item.entities?.length ?? 0) &&
    entities.every((id, k) => id === item.entities?.[k]);
  if (same) return item;
  return {
    ...item,
    ...(entity ? { entity } : {}),
    entities,
    ...(services ? { services } : {}),
    gear: { ...item.gear, label: newLabel },
  };
}

/** The plan with every matching mounted piece brought up to date, in one pass; positions, kinds and everything else of a piece stay. */
export function refreshMounted(plan: Plan, candidates: readonly ImportCandidate[]): Refresh {
  const next = new Map<string, Item>();
  const adopted = new Set<string>();
  for (const c of candidates) {
    const item = matchOf(plan, c, candidates);
    if (!item || next.has(item.id)) continue;
    const upd = refreshed(item, c);
    if (!c.alreadyLinked) adopted.add(c.key);
    if (upd !== item) next.set(item.id, upd);
  }
  return {
    plan: next.size ? { ...plan, items: plan.items.map((i) => next.get(i.id) ?? i) } : plan,
    changed: [...next.values()].map((i) => i.gear?.label ?? i.kind),
    adopted,
  };
}
