'use client';
import { LinkBreakIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { autoAreaIds, entitiesOfRoom } from '@/features/devices/domain/ha-areas.utils';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useVp } from '@/core/hooks/use-vp';
import type { Room } from '@/features/plans/domain/plan.model';
import { setRoomSensor, type SensorOverride } from '@/features/thermal/domain/thermal.model';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import { Group } from './inspector-shared';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import RoomItems from './room-items';
import { RoomFanField } from './room-fan-field';
import { More, EntityList } from './link-parts';

const TEMP_DOMAINS = ['sensor', 'climate'];
const HUMIDITY_DOMAINS = ['sensor'];
const PRESENCE_DOMAINS = ['binary_sensor'];
const POWER_DOMAINS = ['sensor'];
/** The sensors a room may name besides the ones above: the climate layers pick them by device class unless they are set here (src/features/thermal/domain/room-sensors.utils.ts). */
const EXTRA_SENSORS: { key: SensorOverride; label: string }[] = [
  { key: 'co2', label: 'CO2 sensor' },
  { key: 'light', label: 'Light level sensor' },
  { key: 'noise', label: 'Noise sensor' },
];

export function RoomLink({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const patch = useStore((s) => s.patch);
  const tiny = useVp().vp !== 'regular';
  const { areas, entityArea, load, error, loaded } = useAreas();
  const r = plan.rooms.find((x) => x.id === id);
  const brought = useMemo(
    () => (r ? entitiesOfRoom(plan, r, entityArea, states, areas) : []),
    [plan, r, entityArea, states, areas],
  );
  if (!r) return null;

  const set = (p: Partial<Room>) => patch('room', r.id, p);
  const chosen = r.areas ?? autoAreaIds(r, areas);
  const toggleArea = (aid: string) =>
    set({ areas: chosen.includes(aid) ? chosen.filter((a) => a !== aid) : [...chosen, aid] });
  const linked = !!(
    r.areas ||
    r.tempEntity ||
    r.humidityEntity ||
    r.presenceEntities?.length ||
    r.fans?.length ||
    r.powerEntities?.length ||
    r.sensors
  );

  return (
    <HudPanel title="Link" meta={r.name} onClose={closeInspector} className="inspector link-sheet">
      <Group label="Home Assistant areas">
        <PanelState
          loading={!loaded && !error && !areas.length}
          error={!areas.length ? error : null}
          errorTitle="Home Assistant areas did not load"
          still="You can still pick sensors one by one below."
          onRetry={() => void load()}
          empty={loaded && !areas.length}
          emptyTitle="No areas in Home Assistant"
          emptyText="Add areas in Home Assistant and they show up here. Rooms are matched by name until then."
          label="Loading areas"
          lines={2}
        >
          <div className="chips">
            {areas.map((a) => (
              <button
                key={a.id}
                type="button"
                className="preset"
                aria-pressed={chosen.includes(a.id)}
                onClick={() => toggleArea(a.id)}
              >
                {a.name}
              </button>
            ))}
          </div>
        </PanelState>
        {r.areas ? (
          <button type="button" className="btn" onClick={() => set({ areas: undefined })}>
            Match by room name
          </button>
        ) : (
          <small className="field-note">
            Matched by room name. Pick areas to set them explicitly.
          </small>
        )}
        {!!areas.length && (
          <details className="brought">
            <summary>{brought.length} entities in this room</summary>
            <ul>
              {brought.slice(0, 60).map((e) => (
                <li key={e}>
                  <span>{states[e]?.attributes.friendly_name ?? e}</span>
                  <small>{e}</small>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Group>
      <EntityPicker
        label="Temperature sensor"
        value={r.tempEntity}
        onChange={(tempEntity) => set({ tempEntity })}
        domains={TEMP_DOMAINS}
        preferAreas={chosen}
      />
      <EntityPicker
        label="Humidity sensor"
        value={r.humidityEntity}
        onChange={(humidityEntity) => set({ humidityEntity })}
        domains={HUMIDITY_DOMAINS}
        preferAreas={chosen}
      />
      <RoomFanField room={r} areaIds={chosen} />
      <More tiny={tiny}>
        <EntityList
          label="Presence sensors"
          values={r.presenceEntities ?? []}
          onChange={(presenceEntities) => set({ presenceEntities })}
          domains={PRESENCE_DOMAINS}
          preferAreas={chosen}
        />
        <EntityList
          label="Power sensors"
          values={r.powerEntities ?? []}
          onChange={(powerEntities) => set({ powerEntities })}
          domains={POWER_DOMAINS}
          preferAreas={chosen}
        />
        {EXTRA_SENSORS.map(({ key, label }) => (
          <EntityPicker
            key={key}
            label={label}
            value={r.sensors?.[key]}
            onChange={(entity) => set({ sensors: setRoomSensor(r.sensors, key, entity) })}
            domains={POWER_DOMAINS}
            preferAreas={chosen}
          />
        ))}
        <RoomItems type="room" id={r.id} />
        <button
          className="btn"
          disabled={!linked}
          onClick={() =>
            set({
              areas: undefined,
              tempEntity: undefined,
              humidityEntity: undefined,
              presenceEntities: undefined,
              fans: undefined,
              powerEntities: undefined,
              sensors: undefined,
            })
          }
        >
          <LinkBreakIcon size={14} /> Clear link
        </button>
      </More>
    </HudPanel>
  );
}
