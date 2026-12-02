'use client';
import { useStore } from '@/features/plans/application/plans.store';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { patchCircuit } from '@/features/utilities-layers/domain/circuits.utils';
import type { Circuit } from '@/features/utilities-layers/domain/infra.model';
import './infra-layers.css';

/** Pick the power sensor (W or kW) that measures a circuit. The current choice is always listed, even when Home Assistant no longer reports it. */
export default function CircuitSensorSelect({ circuit }: { circuit: Circuit }) {
  const states = useStore((s) => s.states);
  const replaying = useTimeCursor((s) => s.at !== null);
  const power = Object.values(states)
    .filter(
      (s) =>
        s.entity_id.startsWith('sensor.') &&
        (s.attributes.device_class === 'power' || s.attributes.unit_of_measurement === 'W'),
    )
    .slice(0, 300);
  const known = power.some((s) => s.entity_id === circuit.entity);
  return (
    <label className="ul-field">
      <span className="ul-sum">Power sensor of {circuit.name}</span>
      <select
        value={circuit.entity ?? ''}
        disabled={replaying}
        onChange={(e) =>
          useStore
            .getState()
            .editPlan((p) => patchCircuit(p, circuit.id, { entity: e.target.value }))
        }
      >
        <option value="">None</option>
        {circuit.entity && !known && <option value={circuit.entity}>{circuit.entity}</option>}
        {power.map((s) => (
          <option key={s.entity_id} value={s.entity_id}>
            {s.attributes.friendly_name ?? s.entity_id}
          </option>
        ))}
      </select>
    </label>
  );
}
