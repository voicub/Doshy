'use client';
import { CaretDoubleLeftIcon, CaretDoubleRightIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useReplay } from '@/features/replay/application/replay.store';
import { fromLocalInput, toLocalInput } from '@/features/replay/domain/timeline.utils';

const DAY = 86_400_000;

/** Previous and next event: the arrows around the scrubber. */
export function StepButtons({ children }: { children: React.ReactNode }) {
  const step = useReplay((s) => s.step);
  return (
    <div className="tl-scrub">
      <button
        type="button"
        className="btn tl-step"
        aria-label="Previous event"
        title="Previous event (a light, door, window or motion change)"
        onClick={() => step(-1)}
      >
        <CaretDoubleLeftIcon size={14} />
      </button>
      {children}
      <button
        type="button"
        className="btn tl-step"
        aria-label="Next event"
        title="Next event"
        onClick={() => step(1)}
      >
        <CaretDoubleRightIcon size={14} />
      </button>
    </div>
  );
}

/** Jump to a date and time, same time yesterday, same time last week. Replay only goes back 30 days. */
export function JumpRow({ from, to, at }: { from: number; to: number; at: number }) {
  const shift = useReplay((s) => s.shift);
  const jumpTo = useReplay((s) => s.jumpTo);
  const [msg, setMsg] = useState('');
  const report = (ok: boolean) =>
    setMsg(ok ? '' : 'That moment is not available: replay reaches back 30 days.');
  return (
    <div className="tl-row tl-jump">
      <label className="tl-jumpfield">
        <span className="label">Jump to</span>
        <input
          type="datetime-local"
          className="tl-datetime"
          min={toLocalInput(from)}
          max={toLocalInput(to)}
          value={toLocalInput(Math.min(Math.max(at, from), to))}
          aria-label="Jump to a date and time"
          onChange={(e) => {
            const t = fromLocalInput(e.target.value);
            if (Number.isFinite(t)) void jumpTo(t).then(report);
          }}
        />
      </label>
      <button type="button" className="btn" onClick={() => void shift(-DAY).then(report)}>
        Same time yesterday
      </button>
      <button type="button" className="btn" onClick={() => void shift(-7 * DAY).then(report)}>
        Same time last week
      </button>
      {msg && (
        <span className="tl-jumpmsg" role="status">
          {msg}
        </span>
      )}
    </div>
  );
}
