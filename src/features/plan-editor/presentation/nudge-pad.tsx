'use client';
import { useEffect, useRef, type PointerEvent as RPE } from 'react';
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon } from '@phosphor-icons/react';
import {
  ARROW_DIRS,
  canNudge,
  NUDGE,
  nudgeSelection,
  type NudgeDir,
} from '@/features/plan-editor/application/nudge.utils';
import { useAnnotateUi } from '@/features/plan-editor/application/annotate-ui.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import './nudge-pad.css';

const HOLD_DELAY_MS = 400; // holding a button repeats after this
const HOLD_EVERY_MS = 120; // and then this often

const BUTTONS = [
  { name: 'up', label: 'Move up', dir: ARROW_DIRS.ArrowUp, Icon: ArrowUpIcon },
  { name: 'left', label: 'Move left', dir: ARROW_DIRS.ArrowLeft, Icon: ArrowLeftIcon },
  { name: 'down', label: 'Move down', dir: ARROW_DIRS.ArrowDown, Icon: ArrowDownIcon },
  { name: 'right', label: 'Move right', dir: ARROW_DIRS.ArrowRight, Icon: ArrowRightIcon },
];

type Hold = { delay?: number; every?: number };

/** A tap moves the selection one step; holding keeps moving it, and the whole hold is one undo step. */
function useHoldToNudge() {
  const hold = useRef<Hold | null>(null);
  const owns = useRef(false); // this hold opened the undo step, so it closes it

  const stop = () => {
    const h = hold.current;
    if (!h) return;
    hold.current = null;
    window.clearTimeout(h.delay);
    window.clearInterval(h.every);
    if (owns.current) {
      owns.current = false;
      useStore.getState().endEdit();
    }
  };
  const start = (dir: NudgeDir) => {
    stop();
    const s = useStore.getState();
    if (!s.gesture) {
      owns.current = true;
      s.beginEdit();
    }
    const h: Hold = {};
    hold.current = h;
    if (!nudgeSelection(dir, NUDGE)) return stop();
    h.delay = window.setTimeout(() => {
      h.every = window.setInterval(() => nudgeSelection(dir, NUDGE) || stop(), HOLD_EVERY_MS);
    }, HOLD_DELAY_MS);
  };

  useEffect(() => stop, []); // leaving mid-hold must not leave a timer or an open undo step behind
  return { start, stop };
}

/** Four arrows that move what is selected (a piece, a pillar, a room, a stairs opening) up, down, left or right on the screen. Nothing when nothing movable is selected. */
export default function NudgePad() {
  const note = useAnnotateUi((s) => s.sel); // a note, arrow, dimension or zone picked with the Notes tool
  const multi = useMultiSel((s) => s.ids); // two or more pieces: the pad moves them together
  const movable = useStore((s) => canNudge(s, note, multi));
  const { start, stop } = useHoldToNudge();
  if (!movable) return null;
  return (
    <div className="nudge-pad" role="group" aria-label="Move the selection">
      {BUTTONS.map(({ name, label, dir, Icon }) => (
        <button
          key={name}
          type="button"
          className={`nudge-pad__btn nudge-pad__btn--${name}`}
          aria-label={label}
          onPointerDown={(e: RPE) => e.button === 0 && start(dir)}
          onPointerUp={stop}
          onPointerCancel={stop}
          onPointerLeave={stop}
          onClick={(e) => e.detail === 0 && nudgeSelection(dir, NUDGE)} // the keyboard (Enter, Space) fires a click with no pointer
          onContextMenu={(e) => e.preventDefault()}
        >
          <Icon size={20} aria-hidden />
        </button>
      ))}
    </div>
  );
}
