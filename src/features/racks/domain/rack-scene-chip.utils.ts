// What the small chip on a rack in the home view says: the state of its strip light (a tap switches it) and which door contact reports a door open. Pure; no click, no service
// call and no clock here. The chip is drawn by presentation/rack-scene-chip.tsx.
import type { RGB } from '@/features/devices/domain/light.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { doorStateOf } from './rack-door.utils';
import { lightStateOf, stripColor, type LightKind } from './rack-light.utils';
import { gearName } from './rack-names.utils';
import type { States } from './rack-reading.utils';

export type RackChip = {
  /** The strip light entity, when one is linked. */
  light?: { entity: string; state: LightKind; rgb: RGB };
  /** The doors a contact reports open, in words: `Front door`, `Rear door`. */
  open: string[];
  /** The whole story for a tooltip and a screen reader: `Server cabinet: light on, front door open`. */
  label: string;
};

const LIGHT_WORD: Record<LightKind, string> = {
  on: 'light on',
  off: 'light off',
  unavailable: 'light not answering',
};

const DOORS = [
  { field: 'door', name: 'Front door' },
  { field: 'rearDoor', name: 'Rear door' },
] as const;

/**
 * The chip of a rack, or null when there is nothing to say (no light entity and no door open). A door whose contact does not answer is not "open" (the 3D door shows a
 * padlock instead), so it does not raise the chip on its own.
 */
export function rackChipOf(rack: Item, states: States): RackChip | null {
  const entity = rack.rack?.light?.entity;
  const open = DOORS.flatMap(({ field, name }) => {
    const entityId = rack.rack?.[field];
    return entityId && doorStateOf(entityId, states).state === 'open' ? [name] : [];
  });
  if (!entity && open.length === 0) return null;
  const reading = entity ? lightStateOf(entity, states) : null;
  const parts = [
    ...(reading ? [LIGHT_WORD[reading.state]] : []),
    ...open.map((n) => `${n.toLowerCase()} open`),
  ];
  return {
    ...(entity && reading
      ? {
          light: {
            entity,
            state: reading.state,
            rgb: stripColor(reading, rack.rack?.light?.color).rgb,
          },
        }
      : {}),
    open,
    label: `${gearName(rack)}: ${parts.join(', ')}`,
  };
}
