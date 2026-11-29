'use client';
import { useMemo } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  flowWatts,
  formatPower,
  guessSocEntity,
  isPowerSensor,
  itemById,
  itemLabel,
  readWatts,
  type States,
} from '@/features/energy/domain/flows.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useVp } from '@/core/hooks/use-vp';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import EntityPicker from '@/features/devices/presentation/entity-picker';

export const isPercent = (st: HAState) => st.attributes.unit_of_measurement === '%';

export const nameOf = (states: States, id?: string) =>
  id ? (states[id]?.attributes?.friendly_name ?? id) : '';
/** The label of a flow end (the id when its item is gone). */
export const endLabel = (plan: Plan, id: string) => {
  const it = itemById(plan, id);
  return it ? itemLabel(it) : id;
};
export const valueOf = (states: States, id?: string) => {
  const w = readWatts(id ? states[id] : undefined);
  return w === undefined ? 'n/a' : formatPower(w);
};
/** One undo step for a batch of edits. */
export const batch = (fn: () => void) => {
  const s = useStore.getState();
  s.beginEdit();
  fn();
  s.endEdit();
};

export function Chips({
  ids,
  states,
  onPick,
}: {
  ids: string[];
  states: States;
  onPick: (id: string) => void;
}) {
  return (
    <div className="chips" role="group" aria-label="Suggested sensors">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          className="preset flow-chip"
          title={id}
          onClick={() => onPick(id)}
        >
          {nameOf(states, id)} <b>{valueOf(states, id)}</b>
        </button>
      ))}
    </div>
  );
}

/** Where a sensor's sign points, in words. */
export function Reading({
  entity,
  from,
  to,
  invert,
}: {
  entity?: string;
  from: Item;
  to: Item;
  invert?: boolean;
}) {
  const states = useStore((s) => s.states);
  const w = entity
    ? flowWatts({ id: '', from: from.id, to: to.id, entity, invert }, states)
    : undefined;
  if (!entity) return null;
  if (w === undefined)
    return <small className="field-note warn">No reading from this sensor right now.</small>;
  const dir =
    Math.abs(w) < 15
      ? 'Idle right now.'
      : w > 0
        ? `Power flows ${itemLabel(from)} to ${itemLabel(to)}.`
        : `Power flows ${itemLabel(to)} to ${itemLabel(from)}.`;
  return <small className="field-note ok">{`${valueOf(states, entity)}. ${dir}`}</small>;
}

/** "Click" with a mouse, "Tap" on a compact (touch) screen. */
export function useTapWord(): string {
  return useVp().vp !== 'regular' ? 'Tap' : 'Click';
}

export function PowerPicker({
  value,
  onChange,
}: {
  value?: string;
  onChange: (v?: string) => void;
}) {
  return (
    <EntityPicker
      label="Power sensor"
      value={value}
      onChange={onChange}
      domains={['sensor']}
      filter={(st) => isPowerSensor(st)}
    />
  );
}

/** One-click battery charge: the percent sensor shown as lit bars over the battery. */
export function SocRow({ item }: { item: Item }) {
  const states = useStore((s) => s.states);
  const patch = useStore((s) => s.patch);
  const soc = typeof item.params?.soc === 'string' ? item.params.soc : undefined;
  const guess = useMemo(() => (soc ? undefined : guessSocEntity(states)), [states, soc]);
  const set = (v?: string) => {
    const { soc: _drop, ...rest } = item.params ?? {};
    void _drop;
    patch('item', item.id, { params: v ? { ...rest, soc: v } : rest });
  };
  return (
    <div className="stack flow-soc">
      <EntityPicker
        label={`${itemLabel(item)} charge`}
        value={soc}
        onChange={set}
        domains={['sensor']}
        filter={isPercent}
      />
      {guess && (
        <button type="button" className="btn" onClick={() => set(guess)} title={guess}>
          Show charge from {nameOf(states, guess)}
        </button>
      )}
    </div>
  );
}
