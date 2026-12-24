// Pure edits of a device's services for `rackPatch(id, { services })`: each answers the new list (undefined when it is empty, so the field goes away) or a plain reason it refuses.
// The store's `commitPlan` sanitises the result again (`cleanServices`); these only refuse what the sanitiser would silently drop, so the panel can say why.
import { MAX_LABEL, MAX_SERVICES, type ServiceSpec } from './rack.model';

type Held = { services?: readonly ServiceSpec[] };

export type ServiceEdit = { services: ServiceSpec[] | undefined } | { reason: string };

const done = (list: ServiceSpec[]): ServiceEdit => ({ services: list.length ? list : undefined });

const listOf = (item: Held): ServiceSpec[] => [...(item.services ?? [])];

/** Why this label cannot be used (empty, too long, or taken by another service), else null. `except` is the index being renamed. */
export function labelRefusal(item: Held, label: string, except = -1): string | null {
  const text = label.trim();
  if (!text) return 'Give the service a name.';
  if (text.length > MAX_LABEL) return `Names are at most ${MAX_LABEL} characters.`;
  const taken = (item.services ?? []).some(
    (s, i) => i !== except && s.label.toLowerCase() === text.toLowerCase(),
  );
  return taken ? 'A service with that name is already listed.' : null;
}

export function addService(item: Held, spec: ServiceSpec): ServiceEdit {
  const list = listOf(item);
  if (list.length >= MAX_SERVICES)
    return { reason: `That is the most a device can list (${MAX_SERVICES}).` };
  const reason = labelRefusal(item, spec.label);
  if (reason) return { reason };
  return done([...list, { ...spec, label: spec.label.trim() }]);
}

export function removeService(item: Held, index: number): ServiceEdit {
  const list = listOf(item);
  if (!list[index]) return { reason: 'That service is not listed any more.' };
  return done(list.filter((_, i) => i !== index));
}

export function renameService(item: Held, index: number, label: string): ServiceEdit {
  const list = listOf(item);
  if (!list[index]) return { reason: 'That service is not listed any more.' };
  const reason = labelRefusal(item, label, index);
  if (reason) return { reason };
  return done(list.map((s, i) => (i === index ? { ...s, label: label.trim() } : s)));
}

/** Link the service to a status entity, or unlink it (undefined). */
export function setServiceEntity(
  item: Held,
  index: number,
  entity: string | undefined,
): ServiceEdit {
  const list = listOf(item);
  const cur = list[index];
  if (!cur) return { reason: 'That service is not listed any more.' };
  const { entity: _old, ...rest } = cur;
  return done(list.map((s, i) => (i === index ? { ...rest, ...(entity ? { entity } : {}) } : s)));
}

/** Change what kind of thing a service is. */
export function setServiceKind(item: Held, index: number, kind: ServiceSpec['kind']): ServiceEdit {
  const list = listOf(item);
  if (!list[index]) return { reason: 'That service is not listed any more.' };
  return done(list.map((s, i) => (i === index ? { ...s, kind } : s)));
}
