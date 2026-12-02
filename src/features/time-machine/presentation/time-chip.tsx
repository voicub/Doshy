'use client';
import { ClockCounterClockwiseIcon, ListMagnifyingGlassIcon } from '@phosphor-icons/react';
import { toggleReplay, useReplay } from '@/features/replay/application/replay.store';
import { useEventsUi } from '@/features/time-machine/application/events-ui.store';
import './layers-panel.css';

/** The time machine in the Live view's HUD: the history bar (collapsed until pressed) and the event timeline. Next to the Layers button. */
export default function TimeChip() {
  const barOpen = useReplay((s) => s.open);
  const replaying = useReplay((s) => s.replaying);
  const eventsOpen = useEventsUi((s) => s.open);
  return (
    <div className="lp-menu tm-chip">
      <button
        type="button"
        className={`hud lp-btn${replaying ? ' tm-replaying' : ''}`}
        aria-pressed={barOpen}
        title="History: replay the house at any moment of the last 30 days (Y)"
        onClick={toggleReplay}
      >
        <ClockCounterClockwiseIcon size={18} />
        <span>{replaying ? 'Replay' : 'History'}</span>
      </button>
      <button
        type="button"
        className="hud lp-btn"
        aria-pressed={eventsOpen}
        title="Events: doors, motion, appliances and heating in a room or device"
        onClick={() =>
          eventsOpen ? useEventsUi.getState().close() : useEventsUi.getState().show()
        }
      >
        <ListMagnifyingGlassIcon size={18} />
        <span>Events</span>
      </button>
    </div>
  );
}
