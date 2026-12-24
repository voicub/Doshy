// The import wizard's second offer, beside the door contact: the LED strip light of a rack ("Rack LED", "Server rack light", "Homelab strip", the rack's own name). Names only,
// `light.*` only (never a switch: a plain switch is for the owner to pick in the inspector). Pure.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { gearName } from './rack-names.utils';
import { linkedEntityIds } from './rack-import.utils';
import { racksOf } from './rack-ops.utils';
import { suggestLightEntity, type LightCandidate } from './rack-light.utils';

export type LightOffer = { entity: string; name: string };

/** A light whose name says it is the strip of this rack, when the rack has none and no other rack or mounted device already uses it. A lamp or a cabinet of a room may link the same light: that is its own control, not the strip. */
export function lightOffer(
  plan: Plan,
  rackId: string,
  states: Readonly<Record<string, HAState | undefined>>,
  registry: HaRegistry | undefined,
): LightOffer | null {
  const rack = racksOf(plan).find((r) => r.id === rackId);
  if (!rack || rack.rack?.light?.entity) return null;
  const racks = racksOf(plan);
  const taken = new Set([
    ...linkedEntityIds({ items: plan.items.filter((i) => i.mount || racks.includes(i)) }),
    ...racks.flatMap((r) => r.rack?.light?.entity ?? []),
  ]);
  const regById = new Map((registry?.entities ?? []).map((e) => [e.id, e]));
  const pool: LightCandidate[] = Object.values(states).flatMap((st): LightCandidate[] => {
    if (!st || domainOf(st.entity_id) !== 'light' || taken.has(st.entity_id)) return [];
    const reg = regById.get(st.entity_id);
    const device = reg?.deviceId ? registry?.devices.find((d) => d.id === reg.deviceId) : undefined;
    const areaId = reg?.areaId ?? device?.areaId;
    return [
      {
        entity_id: st.entity_id,
        name: st.attributes?.friendly_name,
        area: areaId ? registry?.areas.find((a) => a.id === areaId)?.name : undefined,
      },
    ];
  });
  const best = suggestLightEntity({ name: gearName(rack) }, pool);
  if (!best) return null;
  return {
    entity: best.entity_id,
    name: states[best.entity_id]?.attributes?.friendly_name?.trim() || best.entity_id,
  };
}

/** Link the strip light of a rack: only when the rack has none (an existing link is never replaced). Null when the rack is missing or already has one. */
export function setRackLightEntity(plan: Plan, rackId: string, entity: string): Plan | null {
  const rack = plan.items.find((i) => i.id === rackId);
  if (!rack || rack.rack?.light?.entity) return null;
  const next: Item = { ...rack, rack: { ...rack.rack, light: { ...rack.rack?.light, entity } } };
  return { ...plan, items: plan.items.map((i) => (i.id === rackId ? next : i)) };
}
