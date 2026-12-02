// The entities a replay of the past must follow for the figures to be right at a past moment: the people, their room sensors, the presence sensors of the rooms and the
// coordinate sensors of the radars. The history layer (src/features/time-machine and src/features/replay) adds this list to the entities it fetches. Pure.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { PresenceSettings } from '@/features/presence/domain/presence-settings.model';
import { discoverSensors, peopleOf, slugsOf } from '@/features/presence/domain/presence.utils';
import { isPresenceKind, targetEntitiesOf } from './occupancy-field.utils';

/** Entity ids (all present in `states`) that occupancy reads, people and their room sensors first so a cap keeps them. */
export function occupancyEntities(
  plan: Pick<Plan, 'rooms' | 'items'>,
  states: Record<string, HAState>,
  presence: Pick<PresenceSettings, 'people' | 'trackers'>,
): string[] {
  const out = new Set<string>();
  const add = (id: string | undefined) => id && states[id] && out.add(id);
  const people = peopleOf(states, presence.trackers);
  const slugs = people.map((p) => slugsOf(p, people));
  const all = [...new Set(slugs.flat())];
  people.forEach((p, i) => {
    add(p.entity);
    const own = presence.people[p.entity]?.sensor;
    if (own) add(own);
    else for (const s of discoverSensors(slugs[i], all, states)) add(s);
  });
  for (const r of plan.rooms) for (const id of r.presenceEntities ?? []) add(id);
  for (const it of plan.items) {
    if (!it.entity || !isPresenceKind(it.kind)) continue;
    add(it.entity);
    for (const t of targetEntitiesOf(states, it.entity)) add(t);
  }
  return [...out];
}
