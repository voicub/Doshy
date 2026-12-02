'use client';
import NumField from '@/core/components/ui/num-field';
import {
  FOV_RANGE,
  UNITS,
  fieldOf,
  planTargets,
  readTargets,
} from '@/features/occupancy/domain/occupancy-field.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { Group } from '@/features/plan-editor/presentation/inspector-shared';

const UNIT_LABEL = { mm: 'Millimetres', cm: 'Centimetres', m: 'Metres' } as const;

/**
 * What a presence or motion sensor sees, and how its radar coordinates land on the plan: the sensor's own position and turn are the piece's, the angle and range are
 * set here, and the unit and mirror fix a radar whose numbers do not match. The green fan and the white dots on the floor show the result while the piece is selected.
 */
export default function SensorOptions({ item }: { item: Item }) {
  const patch = useStore((s) => s.patch);
  const states = useStore((s) => s.states);
  const entity = item.entity;
  const reading = entity ? readTargets(states, entity) : null;
  const field = fieldOf(item, reading?.unit);
  const set = (p: Record<string, number | string | boolean>) =>
    patch('item', item.id, { params: { ...item.params, ...p } });
  const seen = entity ? planTargets(item, states, entity) : null;
  const note = !entity
    ? 'Link this sensor to a Home Assistant entity (Home Assistant view) and Doshy shows people near it.'
    : !reading
      ? 'This sensor only says on or off, so Doshy puts the figure near it and aims the cone the way the piece faces.'
      : `The radar reports positions: ${seen?.points.length ?? 0} in view now${reading.points.length > (seen?.points.length ?? 0) ? ` (${reading.points.length - (seen?.points.length ?? 0)} outside the cone, ignored)` : ''}. Walk across the room: the white dots should follow you. Turn the piece to aim it.`;
  return (
    <Group label="What it sees">
      <small className="field-note">{note}</small>
      <div className="grid3">
        <NumField
          label="Angle"
          unit="deg"
          value={field.fov}
          min={FOV_RANGE.fovMin}
          max={FOV_RANGE.fovMax}
          step={10}
          onChange={(v) => set({ fov: v })}
        />
        <NumField
          label="Range"
          unit="m"
          value={field.range}
          min={FOV_RANGE.rangeMin}
          max={FOV_RANGE.rangeMax}
          step={0.5}
          onChange={(v) => set({ range: v })}
        />
      </div>
      {reading && (
        <details className="sec-adv">
          <summary>Radar numbers</summary>
          <div className="presets" role="group" aria-label="Unit of the radar numbers">
            {UNITS.map((u) => (
              <button
                key={u}
                type="button"
                className="preset"
                aria-pressed={field.unit === u}
                onClick={() => set({ occUnit: u })}
              >
                {UNIT_LABEL[u]}
              </button>
            ))}
          </div>
          <div className="presets" role="group" aria-label="Left and right">
            <button
              type="button"
              className="preset"
              aria-pressed={!field.flip}
              onClick={() => set({ occFlip: false })}
            >
              Normal
            </button>
            <button
              type="button"
              className="preset"
              aria-pressed={field.flip}
              onClick={() => set({ occFlip: true })}
            >
              Mirror left and right
            </button>
          </div>
          <NumField
            label="Extra turn"
            unit="deg"
            value={field.turn}
            min={-180}
            max={180}
            step={15}
            onChange={(v) => set({ occTurn: v })}
          />
          <small className="field-note">
            If the dot walks the wrong way, try Mirror; if it is turned, add an extra turn of 90 or
            180 degrees. The unit comes from the radar when it says it.
          </small>
        </details>
      )}
    </Group>
  );
}
