'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import PanelState from '@/core/components/ui/panel-state';
import HudPanel from '@/core/components/ui/hud-panel';
import Segmented from '@/core/components/ui/segmented';
import { overheatSentence } from '@/features/daylight/domain/overheat.utils';
import {
  OVERHEAT_DAYS,
  useThermalUi,
  type OverheatDay,
} from '@/features/thermal/application/thermal-ui.store';
import { retryOverheat, useOverheat } from '@/features/thermal/application/use-overheat';
import { OverheatSettingsFields } from './thermal-settings';
import './climate.css';

const DAY_LABEL: Record<OverheatDay, string> = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  summer: 'Summer day',
};

/** Rooms ranked by hours above the limit, with the sun they let in and the blinds suggestion; and the assumptions the estimate rests on. */
export default function OverheatPanel({ onClose }: { onClose: () => void }) {
  const day = useThermalUi((s) => s.ohDay);
  const setDay = useThermalUi((s) => s.setOhDay);
  const run = useOverheat();
  return (
    <HudPanel title="Overheating" onClose={onClose} className="drawer cl-panel">
      <div className="cl-body">
        <Segmented
          label="Day to study"
          value={day}
          options={OVERHEAT_DAYS}
          format={(d) => DAY_LABEL[d]}
          onChange={setDay}
        />
        <PanelState
          loading={!run}
          label="Working out the sun through the windows"
          lines={4}
          error={run?.status === 'error' ? (run.error ?? true) : null}
          errorTitle="The study could not run"
          errorText={plainError(run?.error, 'Doshy could not work out the overheating.')}
          still="Everything else keeps working."
          onRetry={retryOverheat}
          empty={run?.status === 'ready' && run.rooms.length === 0}
          emptyTitle="No rooms to study"
          emptyText="Draw a room with a window first, then come back."
        >
          {run?.status === 'ready' && (
            <>
              <p className="cl-sentence">
                {run.dayLabel[0].toUpperCase() + run.dayLabel.slice(1)}, outdoors{' '}
                {Math.round(Math.min(...(run.outdoor?.temp ?? [0])))} to{' '}
                {Math.round(Math.max(...(run.outdoor?.temp ?? [0])))} °C
                {run.outdoor?.source === 'forecast'
                  ? ' (from the forecast)'
                  : run.outdoor?.source === 'preset'
                    ? ' (the design day below)'
                    : ' (the weather now)'}
                .
              </p>
              <ol className="cl-table" aria-label="Rooms, most at risk first">
                {run.rooms.map((r) => (
                  <li key={r.roomId}>
                    <strong>{r.roomName}</strong>
                    <span className="cl-risk" data-risk={r.risk}>
                      {r.risk}
                    </span>
                    <small>
                      {overheatSentence(r, run.limit)} The sun brings in about{' '}
                      {r.gainKwh.toFixed(1)} kWh.
                    </small>
                  </li>
                ))}
              </ol>
            </>
          )}
        </PanelState>
        <p className="cl-note">
          An estimate, not a measurement: one air temperature per room, the real sun and clouds
          through your windows (shaded by walls, roof overhang and neighbours), no air moving
          between rooms and no one opening a window. Change the assumptions to match your house.
        </p>
        <details>
          <summary>Assumptions</summary>
          <OverheatSettingsFields />
        </details>
      </div>
    </HudPanel>
  );
}
