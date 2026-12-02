'use client';
import { useStore } from '@/features/plans/application/plans.store';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import {
  addCircuit,
  circuitsOf,
  colorOf,
  coverage,
  newCircuitId,
  patchCircuit,
  removeCircuit,
} from '@/features/utilities-layers/domain/circuits.utils';
import CircuitSensorSelect from './circuit-sensor-select';
import '@/features/measure/presentation/measure.css';
import './infra-layers.css';

/** The bar of the Circuits tool: pick or add a circuit, name it, give it a rating; the plan layer does the assigning. */
export default function CircuitBar() {
  const plan = useStore((s) => s.plan);
  const picked = useInfraUi((s) => s.circuit);
  const circuits = circuitsOf(plan);
  const open = circuits.find((c) => c.id === picked);
  const cov = coverage(plan);
  const hasPanel = plan.items.some((i) => i.kind === 'lv_fuse_box');
  const add = () => {
    const id = newCircuitId(plan);
    useStore
      .getState()
      .editPlan((p) => addCircuit(p, { id, name: `Circuit ${circuitsOf(p).length + 1}` }));
    useInfraUi.getState().set({ circuit: id });
  };
  return (
    <aside className="mz-bar hud brackets" aria-label="Circuits tool">
      <div className="plan-bar-row mz-row">
        <b>Circuits</b>
        <label className="mz-field">
          <span>Circuit</span>
          <select
            value={picked ?? ''}
            onChange={(e) => useInfraUi.getState().set({ circuit: e.target.value || null })}
          >
            <option value="">Pick one...</option>
            {circuits.map((c, i) => (
              <option key={c.id} value={c.id} style={{ color: colorOf(c, i) }}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button className="mz-chip" onClick={add}>
          New circuit
        </button>
        {open && (
          <>
            <label className="mz-field">
              <span>Name</span>
              <input
                type="text"
                maxLength={40}
                value={open.name}
                onChange={(e) =>
                  useStore
                    .getState()
                    .editPlan((p) => patchCircuit(p, open.id, { name: e.target.value }))
                }
              />
            </label>
            <label className="mz-field">
              <span>Breaker (A)</span>
              <input
                type="number"
                min={1}
                max={125}
                value={open.amps ?? 16}
                onChange={(e) =>
                  useStore
                    .getState()
                    .editPlan((p) => patchCircuit(p, open.id, { amps: Number(e.target.value) }))
                }
              />
            </label>
            <CircuitSensorSelect circuit={open} />
            <button
              className="mz-chip"
              onClick={() => {
                useStore.getState().editPlan((p) => removeCircuit(p, open.id));
                useInfraUi.getState().set({ circuit: null });
              }}
            >
              Delete circuit
            </button>
          </>
        )}
        <span className="field-note mz-note">
          {!hasPanel
            ? 'Place an Electrical fuse box (Lighting and devices) first: the lines start there. '
            : !open
              ? 'Pick or add a circuit. '
              : 'Tap a socket, light or appliance to put it on this circuit (tap again to take it off). Tap an empty floor for the whole room. Drag a rectangle for everything inside. '}
          {cov.powered > 0 && `${cov.covered} of ${cov.powered} powered pieces have a circuit.`}
        </span>
      </div>
    </aside>
  );
}
