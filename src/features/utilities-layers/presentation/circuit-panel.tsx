'use client';
import { useMemo } from 'react';
import EmptyState from '@/core/components/ui/empty-state';
import { useStore } from '@/features/plans/application/plans.store';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import {
  addCircuit,
  colorOf,
  coverage,
  itemsOn,
  newCircuitId,
  ratedWatts,
} from '@/features/utilities-layers/domain/circuits.utils';
import {
  circuitRows,
  loadColor,
  suggestCircuits,
  totalLoad,
} from '@/features/utilities-layers/domain/circuits-load.utils';
import CircuitSensorSelect from './circuit-sensor-select';
import './infra-layers.css';

const STATUS_TEXT = {
  over: 'Above the breaker rating',
  high: 'Close to the breaker rating',
  ok: '',
  unknown: 'No power sensor',
} as const;
const label = (kind: string) => CATALOG[kind]?.label ?? kind;

/** The circuit map in the Layers panel: every breaker with its load, which items it feeds, what has no breaker yet, and circuits suggested from the power sensors of Home Assistant. */
export default function CircuitPanel() {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const picked = useInfraUi((s) => s.circuit);
  const replaying = useTimeCursor((s) => s.at !== null);
  const rows = useMemo(() => circuitRows(plan, states), [plan, states]);
  const total = totalLoad(rows);
  const cov = useMemo(() => coverage(plan), [plan]);
  const suggestions = useMemo(() => suggestCircuits(plan, states), [plan, states]);
  const open = rows.find((r) => r.circuit.id === picked);
  const feeds = open ? itemsOn(plan, open.circuit.id) : [];

  const importAll = () =>
    useStore.getState().editPlan((p) => {
      let next = p;
      for (const s of suggestions) {
        const id = newCircuitId(next);
        next = addCircuit(next, { id, name: s.name, entity: s.entity });
      }
      return next;
    });

  if (!rows.length && !suggestions.length)
    return (
      <EmptyState
        title="No circuits yet"
        text="In Plan mode pick Circuits, add a circuit and tap the sockets and lights it feeds."
      />
    );
  return (
    <div className="ul-body">
      {rows.length > 0 && (
        <p className="ul-sum">
          {rows.length} circuit{rows.length === 1 ? '' : 's'}
          {total.measured > 0 && ` · ${Math.round(total.watts)} W on ${total.measured} measured`}
          {total.unmeasured > 0 && ` · ${total.unmeasured} without a power sensor`}
        </p>
      )}
      <ul className="ul-list">
        {rows.map((r) => {
          const color = loadColor(r.load, colorOf(r.circuit, r.index));
          const share = Math.min(1, r.load.share ?? 0);
          return (
            <li key={r.circuit.id}>
              <button
                type="button"
                className="ul-row"
                aria-pressed={picked === r.circuit.id}
                data-alert={r.load.status === 'over'}
                onClick={() =>
                  useInfraUi
                    .getState()
                    .set({ circuit: picked === r.circuit.id ? null : r.circuit.id })
                }
              >
                <i className="ul-dot" style={{ background: colorOf(r.circuit, r.index) }} />
                <span className="ul-main">
                  {r.circuit.name}
                  <small>
                    {r.circuit.amps ?? 16} A · {r.items} item{r.items === 1 ? '' : 's'}
                    {r.load.watts !== undefined &&
                      ` · ${Math.round(r.load.watts)} W of ${ratedWatts(r.circuit)}`}
                  </small>
                  {r.load.watts !== undefined && (
                    <span className="ul-bar" aria-hidden>
                      <i style={{ width: `${Math.round(share * 100)}%`, background: color }} />
                    </span>
                  )}
                </span>
                <span className="ul-tag">{STATUS_TEXT[r.load.status]}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <p className="ul-note">
          {open.circuit.name} feeds{' '}
          {feeds.length
            ? feeds
                .slice(0, 12)
                .map((i) => label(i.kind))
                .join(', ') + (feeds.length > 12 ? ` and ${feeds.length - 12} more` : '')
            : 'nothing yet'}
          .
        </p>
      )}
      {cov.powered > 0 && (
        <p className="ul-sum">
          {cov.covered} of {cov.powered} powered pieces are on a circuit.
          {cov.missing.length > 0 &&
            ` Not yet: ${cov.missing
              .slice(0, 5)
              .map((i) => label(i.kind))
              .join(', ')}${cov.missing.length > 5 ? '...' : ''}.`}
        </p>
      )}
      {suggestions.length > 0 && (
        <>
          <p className="ul-note">
            {suggestions.length} power sensor{suggestions.length === 1 ? '' : 's'} in Home Assistant
            look like breakers:{' '}
            {suggestions
              .slice(0, 4)
              .map((s) => s.name)
              .join(', ')}
            {suggestions.length > 4 ? '...' : ''}.
          </p>
          <button type="button" className="ul-btn" disabled={replaying} onClick={importAll}>
            Add {suggestions.length} circuit{suggestions.length === 1 ? '' : 's'} from these sensors
          </button>
        </>
      )}
      {open && <CircuitSensorSelect circuit={open.circuit} />}
    </div>
  );
}
