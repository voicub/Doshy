'use client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CrosshairIcon,
  EjectIcon,
  SwapIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useId, useState } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackEdit } from '@/features/racks/application/use-rack-edit';
import { whyNudge } from '@/features/racks/application/use-rack-panel-keys';
import { checkFit } from '@/features/racks/domain/rack-fit.utils';
import { gearDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { gearName, uRange } from '@/features/racks/domain/rack-names.utils';
import {
  fitSentence,
  moveGear,
  nudgeGear,
  removeGear,
  unmountGear,
} from '@/features/racks/domain/rack-ops.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Mount } from '@/features/racks/domain/rack.model';

type Props = {
  rack: Item;
  item: Item;
  items: readonly Item[];
  capacity: number;
  editable: boolean;
  say: (text: string, undo?: boolean) => void;
};

/** `Move to U...`: a number checked as it is typed, with the reason when the place is not free. */
function MoveTo({ rack, item, items, capacity, editable, say }: Props) {
  const id = useId();
  const n = gearDefOf(item.kind)?.gear.u ?? 1;
  const here = item.mount?.u ?? 1;
  const [text, setText] = useState('');
  const u = text.trim() === '' ? null : Number(text);
  const fit =
    u === null || !Number.isInteger(u) || !item.mount
      ? null
      : checkFit(rack, items, item.kind, { ...item.mount, u }, item.id);
  const reason = u === null ? '' : !fit ? 'Type a whole number of a row.' : fitSentence(fit);
  const go = () => {
    if (u === null || !fit?.ok) return;
    if (u === here) return say('It is already there.');
    const done = rackEdit((p) => moveGear(p, item.id, { u }));
    if (done) say(`Moved to ${uRange(u, n)}.`);
    setText('');
  };
  return (
    <div className="rk-moveto">
      <label className="field" htmlFor={id}>
        <Eyebrow>Move to U</Eyebrow>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={Math.max(1, capacity - n + 1)}
          value={text}
          disabled={!editable}
          placeholder={String(here)}
          aria-describedby={`${id}-why`}
          aria-invalid={u !== null && !fit?.ok}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') go();
            else if (e.key === 'Escape') e.stopPropagation();
          }}
        />
      </label>
      <button type="button" className="btn" disabled={!editable || !fit?.ok} onClick={go}>
        Move
      </button>
      <small
        id={`${id}-why`}
        className={`field-note${u !== null && !fit?.ok ? ' warn' : ''}`}
        role="status"
      >
        {reason}
      </small>
    </div>
  );
}

/**
 * The tap alternative to dragging, for the selected device: Move up, Move down, Move to U, Flip front and rear (a 0U strip changes side instead), Unmount (it stays on the floor
 * in front of the rack) and Remove. Every action is one undo step; a refused move says why in a sentence.
 */
export default function RackDeviceRow(p: Props) {
  const { rack, item, editable, say } = p;
  const def = gearDefOf(item.kind);
  const m = item.mount;
  if (!def || !m) return null;
  const n = def.gear.u;
  const rear = m.face === 'rear';
  const nudge = (du: number) => {
    const plan = useStore.getState().plan;
    if (rackEdit((q) => nudgeGear(q, item.id, du))) say(`Moved to ${uRange(m.u + du, n)}.`);
    else say(whyNudge(plan, rack, item, du));
  };
  const flip = () => {
    const to: Partial<Mount> =
      n === 0 ? { slot: m.slot === 1 ? 0 : 1 } : { face: rear ? 'front' : 'rear' };
    const plan = useStore.getState().plan;
    if (rackEdit((q) => moveGear(q, item.id, to))) {
      if (to.face) useRackUi.getState().setFace(to.face);
      say(to.face ? `Now on the ${to.face}.` : 'Moved to the other side.');
    } else say(fitSentence(checkFit(rack, plan.items, item.kind, { ...m, ...to }, item.id)));
  };
  const out = (kind: 'unmount' | 'remove') => {
    const name = gearName(item);
    const done = rackEdit((q) =>
      kind === 'unmount' ? unmountGear(q, item.id) : removeGear(q, item.id),
    );
    if (!done) return;
    useRackUi.getState().select(null);
    say(
      kind === 'unmount' ? `${name} is on the floor in front of the rack.` : `Removed ${name}.`,
      true,
    );
  };
  return (
    <section className="rkp-sec rk-actions" aria-label="Selected device">
      <Eyebrow>Selected</Eyebrow>
      <p className="rk-actions-name">
        <b>{gearName(item)}</b>{' '}
        <span>
          {uRange(m.u, n)}, {rear ? 'rear' : 'front'}
        </span>
      </p>
      <div className="rk-btns">
        {n > 0 && (
          <>
            <button type="button" className="btn" disabled={!editable} onClick={() => nudge(1)}>
              <ArrowUpIcon size={14} aria-hidden /> Move up
            </button>
            <button type="button" className="btn" disabled={!editable} onClick={() => nudge(-1)}>
              <ArrowDownIcon size={14} aria-hidden /> Move down
            </button>
          </>
        )}
        <button type="button" className="btn" disabled={!editable} onClick={flip}>
          <SwapIcon size={14} aria-hidden /> {n === 0 ? 'Other side' : 'Flip front and rear'}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => useRackUi.getState().locateItem(item.id)}
        >
          <CrosshairIcon size={14} aria-hidden /> Locate
        </button>
        <button type="button" className="btn" disabled={!editable} onClick={() => out('unmount')}>
          <EjectIcon size={14} aria-hidden /> Unmount
        </button>
        <button
          type="button"
          className="btn danger"
          disabled={!editable}
          onClick={() => out('remove')}
        >
          <TrashIcon size={14} aria-hidden /> Remove
        </button>
      </div>
      {n > 0 && <MoveTo {...p} />}
      <p className="hint rk-keys">
        Arrow up and down move it one U. [ and ] walk the devices. Delete removes it.
      </p>
    </section>
  );
}
