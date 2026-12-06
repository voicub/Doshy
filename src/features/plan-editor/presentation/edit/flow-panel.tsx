'use client';
import { ArrowsLeftRightIcon, TrashIcon } from '@phosphor-icons/react';
import { escapeTaken } from '@/core/utils/escape-claim.utils';
import { useEffect, useMemo, useState } from 'react';
import {
  autoInvert,
  flowsOf,
  flowWatts,
  formatPower,
  itemById,
  itemLabel,
  rankPowerEntities,
  readWatts,
  roleOf,
  wordsFor,
} from '@/features/energy/domain/flows.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import HudPanel from '@/core/components/ui/hud-panel';
import MonoLabel from '@/core/components/ui/mono-label';
import { useFlowUi } from '@/features/plan-editor/application/flow-ui.store';
import AutoConnect from './flow-auto-connect';
import { Chips, PowerPicker, Reading, SocRow, endLabel, useTapWord } from './flow-parts';
import './flow-panel.css';

const MAX_SUGGESTIONS = 4;

function Draft({ from, to }: { from: Item; to: Item }) {
  const states = useStore((s) => s.states);
  const addFlow = useStore((s) => s.addFlow);
  const [entity, setEntity] = useState<string>();
  const ranked = useMemo(
    () => rankPowerEntities(states, wordsFor(roleOf(from.kind), roleOf(to.kind))),
    [states, from.kind, to.kind],
  );
  const suggestions = ranked.ids.slice(0, Math.min(MAX_SUGGESTIONS, ranked.matched));
  const connect = () => {
    if (!entity) return;
    const w = readWatts(states[entity]);
    const id = addFlow({
      from: from.id,
      to: to.id,
      kind: 'power',
      entity,
      invert: autoInvert(roleOf(from.kind), roleOf(to.kind), w) || undefined,
    });
    if (id) useFlowUi.getState().selectFlow(id);
  };
  const swap = () => useFlowUi.setState({ from: to.id, to: from.id });
  return (
    <div className="stack">
      <div className="flow-ends">
        <b>{itemLabel(from)}</b>
        <button
          type="button"
          className="icon-btn"
          aria-label="Swap the two ends"
          title="Swap the two ends"
          onClick={swap}
        >
          <ArrowsLeftRightIcon size={14} />
        </button>
        <b>{itemLabel(to)}</b>
      </div>
      {suggestions.length > 0 && (
        <div className="field">
          <MonoLabel>Suggested</MonoLabel>
          <Chips ids={suggestions} states={states} onPick={setEntity} />
        </div>
      )}
      <PowerPicker value={entity} onChange={setEntity} />
      <Reading entity={entity} from={from} to={to} />
      <div className="flow-actions">
        <button type="button" className="btn primary" disabled={!entity} onClick={connect}>
          Connect
        </button>
        <button type="button" className="btn" onClick={() => useFlowUi.getState().resetDraft()}>
          Start over
        </button>
      </div>
    </div>
  );
}

function FlowEditor({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const patchFlow = useStore((s) => s.patchFlow);
  const removeFlow = useStore((s) => s.removeFlow);
  const f = plan.flows?.find((x) => x.id === id);
  const from = f && itemById(plan, f.from);
  const to = f && itemById(plan, f.to);
  const tap = useTapWord();
  if (!f || !from || !to) return null;
  const batteries = [from, to].filter((i) => roleOf(i.kind) === 'battery');
  return (
    <div className="stack">
      <div className="flow-ends">
        <b>{itemLabel(from)}</b>
        <span aria-hidden>to</span>
        <b>{itemLabel(to)}</b>
      </div>
      <PowerPicker
        value={f.entity}
        onChange={(entity) => patchFlow(id, { entity, ...(entity ? {} : { invert: undefined }) })}
      />
      <Reading entity={f.entity} from={from} to={to} invert={f.invert} />
      <small className="field-note flow-flipnote">
        Flip direction if the pulses run the wrong way.
      </small>
      <div className="flow-actions">
        <button
          type="button"
          className="btn"
          aria-pressed={!!f.invert}
          onClick={() => patchFlow(id, { invert: f.invert ? undefined : true })}
          title="Use when the pulses run the wrong way"
        >
          Flip direction
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            removeFlow(id);
            useFlowUi.getState().selectFlow(null);
          }}
        >
          <TrashIcon size={14} /> Remove line
        </button>
      </div>
      {batteries.map((b) => (
        <SocRow key={b.id} item={b} />
      ))}
      <p className="hint">{tap} another item to start a new line.</p>
    </div>
  );
}

function Lines() {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const selected = useFlowUi((s) => s.flow);
  const flows = flowsOf(plan);
  if (!flows.length) return null;
  return (
    <div className="field">
      <MonoLabel>Lines</MonoLabel>
      <ul className="flow-list">
        {flows.map((f) => {
          const w = flowWatts(f, states);
          return (
            <li key={f.id}>
              <button
                type="button"
                className="flow-row"
                aria-pressed={f.id === selected}
                onClick={() => useFlowUi.getState().selectFlow(f.id === selected ? null : f.id)}
              >
                <span>
                  {endLabel(plan, f.from)} to {endLabel(plan, f.to)}
                </span>
                <em>{f.entity ? (w === undefined ? 'n/a' : formatPower(w)) : 'no sensor'}</em>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Connect tool of the Home Assistant view: pick two items, pick a power sensor, and a live line runs between them. */
export default function FlowPanel() {
  const { on, from, to, flow: picked, setOn } = useFlowUi();
  const tap = useTapWord();
  const plan = useStore((s) => s.plan);
  const flow = picked && plan.flows?.some((f) => f.id === picked) ? picked : null; // a removed or undone line is no longer selected
  const a = from ? itemById(plan, from) : undefined;
  const b = to ? itemById(plan, to) : undefined;

  useEffect(() => () => useFlowUi.getState().setOn(false), []);
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        escapeTaken(e) ||
        (e.target instanceof Element && e.target.matches('input,textarea,select'))
      )
        return;
      const ui = useFlowUi.getState();
      if (ui.flow) ui.selectFlow(null);
      else if (ui.from) ui.resetDraft();
      else ui.setOn(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);
  if (!on) return null;

  const hint = a
    ? `Now ${tap.toLowerCase()} where the power goes.`
    : `${tap} the item the power comes from, then the one it goes to.`;
  return (
    <HudPanel title="Connect energy" onClose={() => setOn(false)} className="flow-panel">
      <div className="stack">
        {flow ? (
          <FlowEditor id={flow} />
        ) : a && b ? (
          <Draft key={`${a.id}-${b.id}`} from={a} to={b} />
        ) : (
          <>
            <p className="hint" role="status">
              {hint}
            </p>
            <AutoConnect />
          </>
        )}
        {!(a && b) && <Lines />}
        {!(a && b) &&
          plan.items
            .filter((i) => roleOf(i.kind) === 'battery' && flow === null)
            .map((i) => <SocRow key={i.id} item={i} />)}
      </div>
    </HudPanel>
  );
}
