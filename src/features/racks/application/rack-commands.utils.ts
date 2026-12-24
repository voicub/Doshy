// The rows the command palette and the Tools sheet list for racks: one `Open rack <name>` per rack of the plan, and `Rack light on` / `Rack light off` for a rack with a light
// entity (not while a past moment is replayed). Pure list builder; `run` opens the rack in the Live view or switches the light.
import { useStore } from '@/features/plans/application/plans.store';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import { lightStateOf } from '@/features/racks/domain/rack-light.utils';
import { racksOf } from '@/features/racks/domain/rack-ops.utils';
import { uniqueNames } from '@/features/racks/domain/rack-names.utils';
import type { States } from '@/features/racks/domain/rack-reading.utils';
import { useRackUi } from './rack-ui.store';

export type RackCommand = { id: string; label: string; run: () => void };

/** Open a rack: the Live view on the rack's level, the Rack panel open and the camera on its front. A rack that is gone does nothing. */
export function openRackView(rackId: string): void {
  const s = useStore.getState();
  const rack = s.plan.items.find((i) => i.id === rackId);
  if (!rack) return;
  if (s.view !== 'live') s.setView('live');
  s.setActiveLevel(levelIdOf(s.plan, rack));
  useRackUi.getState().openRack(rackId);
}

/** Switch a rack's light to `on`: through the guarded optimistic device path, and only when it is not already there (a light that does not answer is left alone). */
export function setRackLightOn(entity: string, on: boolean): void {
  const s = useStore.getState();
  if (lightStateOf(entity, s.states).state === (on ? 'off' : 'on')) void s.toggle(entity);
}

/**
 * Two racks of the same name are told apart by a number: `Open rack Server cabinet 42U`, `Open rack Server cabinet 42U (2)`. A rack with a light entity also gets
 * `Rack light on` and `Rack light off` (named after the rack when more than one rack has a light, and marked `, not answering` while the light is unavailable: the press
 * would do nothing); none while `replaying`. They work from anywhere (the rack need not be open) and reach the light through the guarded device path.
 */
export function rackCommands(
  plan: Plan,
  open: (rackId: string) => void = openRackView,
  setLight: (entity: string, on: boolean) => void = setRackLightOn,
  replaying: boolean = isReplaying(),
  states: States = useStore.getState().states,
): RackCommand[] {
  const racks = racksOf(plan);
  const names = uniqueNames(racks);
  const lit = replaying ? [] : racks.filter((r) => r.rack?.light?.entity);
  return [
    ...racks.map((rack) => ({
      id: `rack:${rack.id}`,
      label: `Open rack ${names.get(rack.id)}`,
      run: () => open(rack.id),
    })),
    ...lit.flatMap((rack) => {
      const entity = rack.rack?.light?.entity ?? '';
      const who = lit.length > 1 ? ` (${names.get(rack.id)})` : '';
      const gone = lightStateOf(entity, states).state === 'unavailable' ? ', not answering' : '';
      return [true, false].map((on) => ({
        id: `rack-light-${on ? 'on' : 'off'}:${rack.id}`,
        label: `Rack light ${on ? 'on' : 'off'}${who}${gone}`,
        run: () => setLight(entity, on),
      }));
    }),
  ];
}
