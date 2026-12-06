'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import { useOverheat } from '@/features/thermal/application/use-overheat';
import {
  OVERHEAT_DAYS,
  useThermalUi,
  type OverheatDay,
} from '@/features/thermal/application/thermal-ui.store';
import { overheatSentence } from '@/features/daylight/domain/overheat.utils';
import Segmented from '@/core/components/ui/segmented';
import './climate.css';

const DAY_LABEL: Record<OverheatDay, string> = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  summer: 'Summer day',
};
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** The overheating layer's controls: the day, the hour, the three rooms most at risk and the way to the full table. */
export default function OverheatControls() {
  const ui = useThermalUi();
  const run = useOverheat();
  const top = run?.rooms.filter((r) => r.hoursAbove > 0).slice(0, 3) ?? [];
  return (
    <div className="cl-controls">
      <Segmented
        label="Day to study"
        value={ui.ohDay}
        options={OVERHEAT_DAYS}
        format={(d) => DAY_LABEL[d]}
        onChange={ui.setOhDay}
      />
      <label className="cl-slider">
        <span>Hour</span>
        <input
          type="range"
          min={0}
          max={23}
          step={1}
          value={ui.ohHour}
          aria-label="Hour of the day"
          aria-valuetext={hh(ui.ohHour)}
          onChange={(e) => ui.setOhHour(Number(e.target.value))}
        />
        <b>{hh(ui.ohHour)}</b>
      </label>
      <p className="cl-note" role="status">
        {!run
          ? 'Working out the sun through the windows...'
          : run.status === 'error'
            ? `The study could not run. ${plainError(run.error)}`
            : top.length === 0
              ? `No room is estimated to pass ${run.limit} °C on ${run.dayLabel}.`
              : top.map((r) => overheatSentence(r, run.limit)).join(' ')}
      </p>
      <div className="cl-actions">
        <button type="button" className="cl-btn" onClick={() => ui.open('overheat')}>
          All rooms and assumptions
        </button>
      </div>
    </div>
  );
}
