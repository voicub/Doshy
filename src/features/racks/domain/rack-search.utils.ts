// Search across every rack of a plan: a rack or a piece of equipment by its name, kind, linked entity, serial or asset tag. Pure.
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { gearDefOf, isRackItem } from './rack-geometry.utils';
import { gearName, kindLabel, uRange } from './rack-names.utils';

export type RackHit = {
  /** The rack or the piece. */
  id: string;
  rackId: string;
  isRack: boolean;
  name: string;
  /** Where it is and what matched: `Core rack, U12 to 14` or `Serial: AB-12`. */
  detail: string;
  score: number;
};

type Field = { label: string; value: string };

/** The words a piece can be found by, in the order that decides which one is shown as the reason for a hit. */
function fieldsOf(it: Item, nameOf?: (entityId: string) => string | undefined): Field[] {
  const out: Field[] = [
    { label: 'Name', value: it.gear?.label ?? '' },
    { label: 'Kind', value: `${kindLabel(it.kind)} ${it.kind.replace(/[_-]+/g, ' ')}` },
    { label: 'Serial', value: it.gear?.serial ?? '' },
    { label: 'Asset', value: it.gear?.asset ?? '' },
  ];
  for (const id of [it.entity, ...(it.entities ?? [])]) {
    if (!id) continue;
    out.push({ label: 'Entity', value: `${id} ${nameOf?.(id) ?? ''}`.trim() });
  }
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Racks and mounted pieces that match every typed word, best first: a word in the name beats one in the kind, which beats a serial, asset tag or entity. A rack lists itself and what it holds.
 * `nameOf` gives the friendly name of an entity so a piece can be found by it too. At most `limit` hits.
 */
export function searchRacks(
  plan: Pick<Plan, 'items'>,
  query: string,
  nameOf?: (entityId: string) => string | undefined,
  limit = 12,
): RackHit[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const racks = new Map(plan.items.filter(isRackItem).map((r) => [r.id, r]));
  const hits: RackHit[] = [];
  for (const it of plan.items) {
    const rackId = racks.has(it.id) ? it.id : it.mount?.rack;
    const rack = rackId ? racks.get(rackId) : undefined;
    if (!rackId || !rack) continue;
    const fields = fieldsOf(it, nameOf);
    const haystack = fields.map((f) => norm(f.value)).join(' | ');
    if (!words.every((w) => haystack.includes(w))) continue;
    const name = gearName(it);
    let score = 0;
    for (const w of words) {
      const label = norm(name);
      score += label.startsWith(w)
        ? 4
        : label.includes(w)
          ? 3
          : norm(fields[1].value).includes(w)
            ? 2
            : 1;
    }
    const why = fields.find((f, k) => k >= 2 && words.some((w) => norm(f.value).includes(w)));
    const isRack = it.id === rackId;
    const at = isRack ? '' : uRange(it.mount?.u ?? 0, gearDefOf(it.kind)?.gear.u ?? 1);
    const where = isRack ? 'Rack' : `${gearName(rack)}, ${at}`;
    hits.push({
      id: it.id,
      rackId,
      isRack,
      name,
      detail: why ? `${why.label}: ${why.value.split(' ')[0]}` : where,
      score: score + (isRack ? 0.5 : 0),
    });
  }
  return hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, limit);
}
