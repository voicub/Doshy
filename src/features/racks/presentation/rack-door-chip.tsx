'use client';
import { DoorIcon, DoorOpenIcon } from '@phosphor-icons/react';
import { useShallow } from 'zustand/react/shallow';
import Eyebrow from '@/core/components/ui/eyebrow';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import {
  doorLabel,
  doorSince,
  doorStateOf,
  type DoorState,
} from '@/features/racks/domain/rack-door.utils';
import { rackDefOf } from '@/features/racks/domain/rack-geometry.utils';
import RackDoorHistory from './rack-door-chip-history';
import RackDoorLink, { doorField, type DoorSide } from './rack-door-link';

type Tone = 'ok' | 'warn' | 'info' | 'idle';

/** Open in the sensor is the one that matters (warning); open in the view is only a preview (info). */
function toneOf(sensor: DoorState | undefined, viewOpen: boolean): Tone {
  if (sensor === 'open') return 'warn';
  if (viewOpen) return 'info';
  return sensor === 'closed' ? 'ok' : 'idle';
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One door: the line `Front door: Rack door contact, closed`, the chip, how long ago it last changed, and its 24 hour strip when a contact is linked. */
function DoorLine({ rack, side }: { rack: Item; side: DoorSide }) {
  const entity = rack.rack?.[doorField(side)];
  const name = useStore((s) =>
    entity ? (s.states[entity]?.attributes.friendly_name ?? entity) : undefined,
  );
  const sensor = useStore(useShallow((s) => doorStateOf(entity, s.states))).state;
  const since = useStore((s) => doorSince(entity, s.states, Date.now()) ?? '');
  const viewOpen = useRackUi((s) => s.open === rack.id && !s.doorShut);
  const label = doorLabel(entity ? sensor : undefined, viewOpen);
  const word = side === 'front' ? 'Front door' : 'Rear door';
  return (
    <li className="rk-door">
      <p className="rk-door-line">
        <span>
          {word}: {name ?? 'no contact linked'}
          {entity ? `, ${sensor}` : ''}
        </span>
        <span
          className={`rk-door-chip is-${toneOf(entity ? sensor : undefined, viewOpen)}`}
          role="status"
        >
          {label}
        </span>
      </p>
      {since && <small className="rk-door-since">{cap(since)}</small>}
      {entity && <RackDoorHistory entity={entity} />}
    </li>
  );
}

/**
 * The doors of the open rack: the state of each door contact (real, from Home Assistant), the chip `Door open (sensor)` or `Door open (view)`, the last 24 hours, a link field for the contact
 * (with the sensor Doshy suggests) and the view toggle. The toggle only swings the 3D door: a door linked to a contact keeps its real state, and the line under the button says so.
 */
export default function RackDoorChip({ rack, editable }: { rack: Item; editable: boolean }) {
  const doors = rackDefOf(rack.kind)?.rack.doors;
  const viewOpen = useRackUi((s) => s.open === rack.id && !s.doorShut);
  if (!doors?.front && !doors?.rear) return null;
  const linked = !!(rack.rack?.door || rack.rack?.rearDoor);
  const Icon = viewOpen ? DoorOpenIcon : DoorIcon;
  return (
    <section className="rkp-sec rk-doors" aria-label="Doors">
      <Eyebrow>Doors</Eyebrow>
      <ul className="rk-door-list">
        {doors.front && <DoorLine rack={rack} side="front" />}
        {doors.rear && <DoorLine rack={rack} side="rear" />}
      </ul>
      <div className="rk-door-toggle">
        <button
          type="button"
          className="btn"
          aria-pressed={viewOpen}
          onClick={() => useRackUi.getState().setDoorShut(viewOpen)}
        >
          <Icon size={14} aria-hidden /> {viewOpen ? 'Close door' : 'Open door'}
        </button>
        <small className="hint">
          {linked
            ? 'This only previews the door in 3D. A door with a contact sensor shows its real state.'
            : 'Swings the door in 3D. Link a contact sensor below to show the real door.'}
        </small>
      </div>
      <details className="rk-door-links">
        <summary>Link a contact sensor</summary>
        {doors.front && (
          <RackDoorLink rack={rack} side="front" editable={editable} other={rack.rack?.rearDoor} />
        )}
        {doors.rear && (
          <RackDoorLink rack={rack} side="rear" editable={editable} other={rack.rack?.door} />
        )}
      </details>
    </section>
  );
}
