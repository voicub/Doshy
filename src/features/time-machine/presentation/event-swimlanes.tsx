'use client';
import { filterOf, type Lane } from '@/features/time-machine/domain/events.utils';

const W = 1000; // the lanes are drawn 1000 units wide, whatever the screen

/** One thin lane per device: a dot at every event. Tapping a lane jumps to the event nearest to the tap. */
export default function EventSwimlanes({
  lanes,
  from,
  to,
  onJump,
  onPick,
}: {
  lanes: Lane[];
  from: number;
  to: number;
  onJump: (t: number) => void;
  /** Tapping a lane's name narrows the list to that device. */
  onPick: (entity: string) => void;
}) {
  const span = Math.max(1, to - from);
  return (
    <ul className="ev-lanes" aria-label="Events per device">
      {lanes.map((lane) => (
        <li key={lane.entity} className="ev-lane">
          <button
            type="button"
            className="ev-lane-name"
            title={`Show only ${lane.name}`}
            onClick={() => onPick(lane.entity)}
          >
            {lane.name}
          </button>
          <svg
            className="ev-lane-track"
            viewBox={`0 0 ${W} 16`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`${lane.name}: ${lane.events.length} events`}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const t = from + ((e.clientX - box.left) / box.width) * span;
              const near = lane.events.reduce((a, b) =>
                Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a,
              );
              onJump(near.t);
            }}
          >
            <line x1="0" x2={W} y1="8" y2="8" className="ev-axis" />
            {lane.events.map((ev, i) => (
              <rect
                key={`${ev.t}-${i}`}
                x={Math.min(W - 3, Math.max(0, ((ev.t - from) / span) * W - 1.5))}
                y="2"
                width="3"
                height="12"
                data-g={filterOf(ev.kind)}
              />
            ))}
          </svg>
        </li>
      ))}
    </ul>
  );
}
