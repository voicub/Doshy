// What the 3D rig of a rack needs from Home Assistant, squeezed into one short string: per piece its LED status, a quarter-step activity, whether its fan spins and its
// battery bars, plus the two door contacts. The rig subscribes to the store through this string, so a poll that changes nothing the rig draws (every attribute tick, a
// temperature that moved a tenth) never re-renders it. Pure.
import { activityOf, entityRole, fanSpinning, type RackStatus } from './rack-readout.utils';
import { deviceStatus } from './rack-service.utils';
import { linkedIds, numberOf, type States } from './rack-reading.utils';
import { doorStateOf, type DoorState } from './rack-door.utils';
import { BATTERY_BARS } from './rack-rig-led.utils';
import type { RigGear } from './rack-rig-gear.utils';

/** Activity is drawn in steps of a quarter: five levels are all a blinking LED can show. */
export const ACTIVITY_STEPS = 4;

export type GearLive = { status: RackStatus; activity: number; fan: boolean; bars?: number };
export type RackLive = { gear: GearLive[]; front: DoorState; rear: DoorState };
export type DoorLinks = { front?: string; rear?: string };

const STATUS_CODE: Record<RackStatus, string> = { on: 'o', off: 'f', problem: 'p', unknown: 'u' };
const CODE_STATUS: Record<string, RackStatus> = { o: 'on', f: 'off', p: 'problem', u: 'unknown' };
const DOOR_CODE: Record<DoorState, string> = { open: 'o', closed: 'c', unknown: 'u' };
const CODE_DOOR: Record<string, DoorState> = { o: 'open', c: 'closed', u: 'unknown' };

/** Bars (0..5) of the first linked battery reading; undefined when the piece links none. Any charge above zero shows at least one bar. */
export function batteryBars(
  item: Pick<RigGear, 'entity' | 'entities'>,
  states: States,
): number | undefined {
  for (const id of linkedIds(item)) {
    const st = states[id];
    if (!st || entityRole(id, st) !== 'battery') continue;
    const n = numberOf(st);
    if (n === undefined || n < 0 || n > 100) continue;
    return Math.max(n > 0 ? 1 : 0, Math.round((n / 100) * BATTERY_BARS));
  }
  return undefined;
}

/** The signature: `<gear>,<gear>/<front><rear>`, a gear being status, activity step, fan and battery bars (`-` for none), e.g. `o31-,f001/cu`. */
export function liveKey(gear: readonly RigGear[], doors: DoorLinks, states: States): string {
  const each = gear.map((g) => {
    const act = Math.round(activityOf(g, states) * ACTIVITY_STEPS);
    const bars = batteryBars(g, states);
    return `${STATUS_CODE[deviceStatus(g, states)]}${act}${fanSpinning(g, states) ? 1 : 0}${bars ?? '-'}`;
  });
  const door = (id: string | undefined) =>
    DOOR_CODE[id ? doorStateOf(id, states).state : 'unknown'];
  return `${each.join(',')}/${door(doors.front)}${door(doors.rear)}`;
}

/** The signature read back. A malformed one reads as nothing known. */
export function parseLiveKey(key: string): RackLive {
  const [gearPart = '', doorPart = 'uu'] = key.split('/');
  const gear = gearPart
    ? gearPart.split(',').map((seg): GearLive => {
        const bars = seg[3] === undefined || seg[3] === '-' ? undefined : Number(seg[3]);
        return {
          status: CODE_STATUS[seg[0]] ?? 'unknown',
          activity: Math.min(1, Math.max(0, Number(seg[1]) / ACTIVITY_STEPS || 0)),
          fan: seg[2] === '1',
          ...(bars === undefined || Number.isNaN(bars) ? {} : { bars }),
        };
      })
    : [];
  return {
    gear,
    front: CODE_DOOR[doorPart[0]] ?? 'unknown',
    rear: CODE_DOOR[doorPart[1]] ?? 'unknown',
  };
}
