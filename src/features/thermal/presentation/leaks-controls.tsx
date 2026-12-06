'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import { useState } from 'react';
import PanelState from '@/core/components/ui/panel-state';
import Segmented from '@/core/components/ui/segmented';
import { useStore } from '@/features/plans/application/plans.store';
import { useLeakHistory, useLeaks } from '@/features/thermal/application/use-leaks';
import { leakOpenings, leakSentence } from '@/features/thermal/domain/leak.utils';
import { LeakSettingsFields } from './thermal-settings';
import './climate.css';

type Span = 'off' | '24 hours' | '7 days';
const SPANS: readonly Span[] = ['off', '24 hours', '7 days'];
const HOURS: Record<Span, number | null> = { off: null, '24 hours': 24, '7 days': 168 };

/** The heat leak layer's controls: who is losing heat now, what the open windows cost over a day or a week, and how the estimate is made. */
export default function LeaksControls() {
  const plan = useStore((s) => s.plan);
  const { leaks, tOut } = useLeaks();
  const [span, setSpan] = useState<Span>('off');
  const { history, loading, error, retry } = useLeakHistory(HOURS[span]);
  const total = leakOpenings(plan).length;
  return (
    <div className="cl-controls">
      <p className="cl-note" role="status">
        {total === 0
          ? 'No window or door can be followed yet: link a contact sensor to a window in Link mode.'
          : tOut === undefined
            ? 'No outdoor temperature was found, so the loss cannot be estimated. Add an outdoor temperature sensor or a weather integration.'
            : leaks.length === 0
              ? `Every window and door is closed. Outdoors is ${tOut.toFixed(1)} °C.`
              : leaks.map(leakSentence).join(' ')}
      </p>
      {total > 0 && (
        <>
          <Segmented
            label="Heat lost in the past"
            value={span}
            options={SPANS}
            format={(s) => (s === 'off' ? 'Now only' : s)}
            onChange={setSpan}
          />
          {span !== 'off' && (
            <PanelState
              loading={(loading || !history) && !error}
              label="Loading the history"
              lines={2}
              error={error}
              errorTitle="Could not load the history"
              errorText={plainError(error, 'Doshy could not read the history.')}
              still="The open windows now are still shown above."
              onRetry={retry}
            >
              <p className="cl-note" role="status">
                {!history
                  ? ''
                  : history.totalKwh < 0.05
                    ? `No noticeable heat was lost through open windows in the last ${span}.`
                    : `About ${history.totalKwh.toFixed(1)} kWh of heat left through open windows in the last ${span}${history.cost !== undefined && history.cost > 0 ? `, worth about ${history.cost.toFixed(2)}` : ''} (estimated). Most: ${history.rooms
                        .slice(0, 2)
                        .map(
                          (r) =>
                            `${plan.rooms.find((x) => x.id === r.roomId)?.name ?? 'a room'} ${r.kwh.toFixed(1)} kWh`,
                        )
                        .join(', ')}.`}
              </p>
            </PanelState>
          )}
        </>
      )}
      <p className="cl-note">
        The arrows only illustrate where cold air comes in. Loss = air that moves through an open
        window (heat rising out of the top, cold air in at the bottom, plus wind) times the indoor
        and outdoor difference. It is good to a factor of two: correct it below when your bills say
        otherwise.
      </p>
      <details>
        <summary>Assumptions</summary>
        <LeakSettingsFields />
      </details>
    </div>
  );
}
