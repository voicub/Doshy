'use client';
import { XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { isFanEntity } from '@/features/devices/domain/entity-class.utils';
import { stateText } from '@/features/devices/domain/entity-suggest.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import MonoLabel from '@/core/components/ui/mono-label';
import { useStore } from '@/features/plans/application/plans.store';
import type { Room } from '@/features/plans/domain/plan.model';
import {
  areaFanSuggestions,
  FAN_DOMAINS,
  MAX_ROOM_FANS,
  roomFans,
} from '@/features/plans/domain/room-fans.utils';
import { addRoomFan, removeRoomFan } from '@/features/plan-editor/domain/room-fan-edit.utils';

const fansFirst = (st: HAState) => isFanEntity(st.entity_id, st);

/** The room's fans in the Link inspector: the ones set on the room, a chip for each fan Home Assistant puts in its areas, and a picker that shows fans first. */
export function RoomFanField({ room, areaIds }: { room: Room; areaIds: readonly string[] }) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const patch = useStore((s) => s.patch);
  const { entityArea } = useAreas();
  const [all, setAll] = useState(false);
  const fans = room.fans ?? [];
  const full = fans.length >= MAX_ROOM_FANS;
  const set = (next: string[] | undefined) => patch('room', room.id, { fans: next });
  const suggestions = areaFanSuggestions(
    states,
    (e) => entityArea[e],
    areaIds,
    roomFans(plan, room, states),
  );
  const nameOf = (id: string) => states[id]?.attributes.friendly_name ?? id;

  return (
    <div className="field">
      <MonoLabel>Fan</MonoLabel>
      {fans.map((id) => (
        <div key={id} className="entity-current">
          <span>
            <b>{nameOf(id)}</b>
            <small>
              {id}
              {states[id] ? ` / ${stateText(states[id])}` : ' / not found'}
            </small>
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove ${id}`}
            onClick={() => set(removeRoomFan(fans, id))}
          >
            <XIcon size={12} />
          </button>
        </div>
      ))}
      {!full &&
        suggestions.map((id) => (
          <button key={id} type="button" className="btn" onClick={() => set(addRoomFan(fans, id))}>
            {suggestions.length === 1 ? `Use ${nameOf(id)} in this area` : nameOf(id)}
          </button>
        ))}
      {full ? (
        <p className="field-note">A room can have up to {MAX_ROOM_FANS} fans.</p>
      ) : (
        <>
          <EntityPicker
            label="Add fan"
            onChange={(v) => v && set(addRoomFan(fans, v))}
            domains={FAN_DOMAINS}
            preferAreas={areaIds}
            filter={all ? undefined : fansFirst}
          />
          <button
            type="button"
            className="btn"
            aria-pressed={all}
            onClick={() => setAll((a) => !a)}
          >
            Show all switches
          </button>
        </>
      )}
      <p className="field-note">The fan shows on the room and can be switched from it.</p>
    </div>
  );
}
