'use client';
import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { rackPatch } from '@/features/racks/application/use-rack-edit';
import { suggestDoorSensor, type DoorCandidate } from '@/features/racks/domain/rack-door.utils';
import { gearName } from '@/features/racks/domain/rack-names.utils';
import { cleanRackMeta } from '@/features/racks/domain/rack-sanitize.utils';

const DOOR_DOMAINS = ['binary_sensor', 'cover'];

export type DoorSide = 'front' | 'rear';
export const doorField = (side: DoorSide): 'door' | 'rearDoor' =>
  side === 'front' ? 'door' : 'rearDoor';

/** Link, change or clear one door contact of a rack: one undo step. */
export function setDoorContact(rack: Item, side: DoorSide, entity: string | undefined): boolean {
  return rackPatch(rack.id, { rack: cleanRackMeta({ ...rack.rack, [doorField(side)]: entity }) });
}

/** The contact Doshy would pick for this rack from what Home Assistant knows ("rack door", "server cabinet door", the rack's own name), or undefined. */
function useDoorSuggestion(rack: Item, skip: string | undefined): DoorCandidate | undefined {
  const load = useAreas((s) => s.load);
  useEffect(() => void load(), [load]);
  const area = useAreas((s) => s.entityArea);
  const names = useAreas(useShallow((s) => Object.fromEntries(s.areas.map((a) => [a.id, a.name]))));
  const name = gearName(rack);
  const id = useStore((s) => {
    const list: DoorCandidate[] = [];
    for (const st of Object.values(s.states)) {
      const domain = st.entity_id.split('.')[0];
      if (!DOOR_DOMAINS.includes(domain) || st.entity_id === skip) continue;
      const a = area[st.entity_id];
      list.push({
        entity_id: st.entity_id,
        name: st.attributes.friendly_name,
        area: a ? names[a] : undefined,
        device_class: st.attributes.device_class,
      });
    }
    return suggestDoorSensor({ name }, list)?.entity_id ?? '';
  });
  const friendly = useStore((s) => (id ? s.states[id]?.attributes.friendly_name : undefined));
  return id ? { entity_id: id, name: friendly } : undefined;
}

type Props = { rack: Item; side: DoorSide; editable: boolean; other?: string };

/** The door contact of one side: the entity picker (binary sensors and covers) and, while none is linked, the sensor Doshy suggests with one press to link it. */
export default function RackDoorLink({ rack, side, editable, other }: Props) {
  const value = rack.rack?.[doorField(side)];
  const label = side === 'front' ? 'Front door contact' : 'Rear door contact';
  const suggestion = useDoorSuggestion(rack, other);
  return (
    <div className="rk-door-link">
      {editable ? (
        <EntityPicker
          label={label}
          value={value}
          onChange={(entity) => setDoorContact(rack, side, entity)}
          domains={DOOR_DOMAINS}
          fit={DOOR_DOMAINS}
        />
      ) : (
        <p className="hint">
          {label}: {value ?? 'none linked'}
        </p>
      )}
      {editable && !value && suggestion && (
        <p className="rk-suggest">
          <span>Looks like a rack door: {suggestion.name ?? suggestion.entity_id}.</span>
          <button
            type="button"
            className="btn"
            onClick={() => setDoorContact(rack, side, suggestion.entity_id)}
          >
            Use it
          </button>
        </p>
      )}
    </div>
  );
}
