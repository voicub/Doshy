// The one thing the Notices tray says about racks: a rack door that is open while an alarm panel of Home Assistant is armed. A display of states that already exist (the door
// contact and the alarm panel); nothing is decided, switched or called from here. Pure.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { doorStateOf } from './rack-door.utils';
import { uniqueNames } from './rack-names.utils';
import { racksOf } from './rack-ops.utils';

export type OpenRack = { id: string; name: string };

/** Any alarm panel in `armed_home`, `armed_away`, `armed_night` and so on (a panel that is disarmed, pending or unavailable is not armed). */
export const alarmArmed = (states: Readonly<Record<string, HAState | undefined>>): boolean =>
  Object.values(states).some(
    (st) =>
      !!st && domainOf(st.entity_id) === 'alarm_control_panel' && st.state.startsWith('armed_'),
  );

/** The racks whose front or rear door contact says open while the alarm is armed; none when nothing is armed. */
export function racksOpenWhileArmed(
  plan: Plan,
  states: Readonly<Record<string, HAState | undefined>>,
): OpenRack[] {
  if (!alarmArmed(states)) return [];
  const racks = racksOf(plan);
  const names = uniqueNames(racks);
  return racks
    .filter((r) =>
      [r.rack?.door, r.rack?.rearDoor].some((d) => doorStateOf(d, states).state === 'open'),
    )
    .map((r) => ({ id: r.id, name: names.get(r.id) ?? r.id }));
}
