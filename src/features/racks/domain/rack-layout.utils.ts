// A mounted piece's position is derived from its rack, never stored as truth: `syncMounts` runs on every plan commit (plans/domain/plan-history.utils.ts), so a rack that is
// moved, turned, lifted, duplicated or loaded carries its equipment, and a piece whose rack vanished is simply set free where it last stood.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { gearDefOf, localPose, rackDefOf, worldPose } from './rack-geometry.utils';

const same = (a: number | undefined, b: number | undefined, eps = 0.0005) =>
  Math.abs((a ?? 0) - (b ?? 0)) <= eps;

/** The item as it must be: sized as its kind, placed by its rack. Returns the same object when nothing differs. */
function placed(it: Item, racks: ReadonlyMap<string, Item>): Item {
  const m = it.mount;
  if (!m) return it;
  const rack = racks.get(m.rack);
  const gdef = gearDefOf(it.kind);
  const rdef = rack ? rackDefOf(rack.kind) : undefined;
  if (!rack || !gdef || !rdef) {
    const { mount: _gone, ...free } = it; // no rack (any more): the piece stays where it stood, a plain item
    return free;
  }
  const pose = worldPose(rack, localPose(rdef.rack, gdef, m));
  if (
    same(it.x, pose.x) &&
    same(it.y, pose.y) &&
    same(it.rot, pose.rot, 0.01) &&
    same(it.elev, pose.elev) &&
    it.level === rack.level &&
    it.w === gdef.w &&
    it.d === gdef.d &&
    it.h === gdef.h
  )
    return it;
  return { ...it, ...pose, w: gdef.w, d: gdef.d, h: gdef.h, level: rack.level };
}

/** A rack is rigid: its size is its kind's. */
function rigid(it: Item): Item {
  const def = CATALOG[it.kind];
  if (!def?.rack || (it.w === def.w && it.d === def.d && it.h === def.h)) return it;
  return { ...it, w: def.w, d: def.d, h: def.h };
}

/** The plan with every mounted piece placed by its rack, racks at their kind's size. The same object (nearly always) when nothing changes; free of cost without racks. */
export function syncMounts(plan: Plan): Plan {
  if (!plan.items.some((i) => i.mount || CATALOG[i.kind]?.rack)) return plan;
  const racks = new Map<string, Item>();
  const stiff = plan.items.map((i) => {
    const r = rigid(i);
    if (CATALOG[r.kind]?.rack) racks.set(r.id, r);
    return r;
  });
  const items = stiff.map((i) => placed(i, racks));
  return items.every((it, k) => it === plan.items[k]) ? plan : { ...plan, items };
}
