'use client';
import { useMemo, useState } from 'react';
import {
  autoInvert,
  isPowerSensor,
  itemById,
  proposeFlows,
  rankPowerEntities,
  readWatts,
  roleOf,
  wordsFor,
  type Proposal,
} from '@/features/energy/domain/flows.utils';
import { useStore } from '@/features/plans/application/plans.store';
import MonoLabel from '@/core/components/ui/mono-label';
import { batch, endLabel, nameOf, valueOf, useTapWord } from './flow-parts';

const MAX_CHOICES = 60;
/** The standard wiring of the energy items in the plan, shown as a preview the user changes and confirms. */
export default function AutoConnect() {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const addFlow = useStore((s) => s.addFlow);
  const [rows, setRows] = useState<Proposal[] | null>(null);
  const tap = useTapWord();
  const available = useMemo(() => proposeFlows(plan).length, [plan]);
  const choices = useMemo(
    () =>
      Object.entries(states)
        .filter(([id, st]) => isPowerSensor({ ...st, entity_id: id }))
        .map(([id]) => id),
    [states],
  );
  if (!rows) {
    return available ? (
      <button
        type="button"
        className="btn primary"
        onClick={() => setRows(proposeFlows(plan, states))}
      >
        Auto-connect my energy system
      </button>
    ) : (
      <p className="hint">
        {plan.items.some((i) => roleOf(i.kind))
          ? `Your energy items are all connected. ${tap} two items to add another line.`
          : 'Add solar panels, an inverter, a battery, a meter or a charger from the catalog (Energy, Garage and EV) and they can be wired up here in one click.'}
      </p>
    );
  }
  const set = (i: number, entity?: string) =>
    setRows((r) => r && r.map((p, j) => (j === i ? { ...p, entity } : p)));
  const ready = rows.filter((r) => r.entity);
  const confirm = () => {
    batch(() => {
      for (const r of ready) {
        const from = itemById(plan, r.from);
        const to = itemById(plan, r.to);
        if (!from || !to || !r.entity) continue;
        addFlow({
          from: r.from,
          to: r.to,
          kind: 'power',
          entity: r.entity,
          invert: autoInvert(r.fromRole, r.toRole, readWatts(states[r.entity])) || undefined,
        });
      }
    });
    setRows(null);
  };
  return (
    <div className="stack">
      <MonoLabel>Proposed lines</MonoLabel>
      {rows.length === 0 && <p className="hint">Everything is already connected.</p>}
      {rows.map((r, i) => {
        const ranked = rankPowerEntities(states, wordsFor(r.fromRole, r.toRole)).ids;
        const list = [
          ...new Set([
            ...(r.entity ? [r.entity] : []),
            ...ranked.filter((id) => choices.includes(id)),
          ]),
        ].slice(0, MAX_CHOICES);
        return (
          <label key={`${r.from}-${r.to}`} className="field">
            <span className="flow-ends">
              <b>{endLabel(plan, r.from)}</b>
              <span aria-hidden>to</span>
              <b>{endLabel(plan, r.to)}</b>
            </span>
            <select value={r.entity ?? ''} onChange={(e) => set(i, e.target.value || undefined)}>
              <option value="">No sensor (skip this line)</option>
              {list.map((id) => (
                <option key={id} value={id}>
                  {nameOf(states, id)} ({valueOf(states, id)})
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <div className="flow-actions">
        <button type="button" className="btn primary" disabled={!ready.length} onClick={confirm}>
          Connect {ready.length} {ready.length === 1 ? 'line' : 'lines'}
        </button>
        <button type="button" className="btn" onClick={() => setRows(null)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
