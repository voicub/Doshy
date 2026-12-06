'use client';
import { useMemo } from 'react';
import EmptyState from '@/core/components/ui/empty-state';
import { useStore } from '@/features/plans/application/plans.store';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import {
  openShutoff,
  previewShutoff,
  useUtilitySafety,
} from '@/features/utilities/application/utility-safety-ui.store';
import {
  drillDown,
  leakRows,
  leakTarget,
  servedBy,
  valveRows,
  pipeLengths,
} from '@/features/utilities-layers/domain/water-layer.utils';
import { KINDS } from '@/features/utilities/domain/utilities.utils';
import { valveTone, wetTone } from './status-tone.utils';
import './infra-layers.css';

const STATE_TEXT = { open: 'Open', closed: 'Closed', unknown: 'State unknown' } as const;

/**
 * The Water layer in the Layers panel: the valves and their state, the leak sensors and, for one picked sensor, which valve stops the water to it with the pipe path
 * highlighted. Closing a valve is never done here: "Review shut-off" opens the existing dialog, whose explicit confirm is the only thing that sends a command.
 */
export default function WaterPanel() {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const preview = useUtilitySafety((s) => s.preview);
  const replaying = useTimeCursor((s) => s.at !== null);
  const valves = useMemo(() => valveRows(plan, states), [plan, states]);
  const leaks = useMemo(
    () => leakRows(plan, states).sort((a, b) => Number(b.wet === 'wet') - Number(a.wet === 'wet')),
    [plan, states],
  );
  const served = useMemo(() => servedBy(plan, states), [plan, states]);
  const lengths = useMemo(() => pipeLengths(plan), [plan]);
  const picked = leaks.find((l) => l.itemId === preview?.itemId);
  const drill = useMemo(
    () => (picked ? drillDown(plan, states, picked) : null),
    [picked, plan, states],
  );

  if (!valves.length && !leaks.length && !lengths.length)
    return (
      <EmptyState
        title="No pipes yet"
        text="In Plan mode pick Pipes, draw the supply and place the shut-off valves."
      />
    );
  return (
    <div className="ul-body">
      {lengths.length > 0 && (
        <p className="ul-sum">
          {lengths.map((l) => `${KINDS[l.kind].label} ${l.metres} m`).join(' · ')}
        </p>
      )}
      {leaks.length > 0 && (
        <ul className="ul-list" aria-label="Leak sensors">
          {leaks.map((l) => (
            <li key={l.itemId}>
              <button
                type="button"
                className="ul-row"
                aria-pressed={preview?.itemId === l.itemId}
                data-alert={l.wet === 'wet'}
                onClick={() => previewShutoff(preview?.itemId === l.itemId ? null : leakTarget(l))}
              >
                <i className="ul-dot" style={{ background: wetTone(l.wet) }} />
                <span className="ul-main">
                  {l.name}
                  <small>{l.room ?? 'Not in a room'}</small>
                </span>
                <span className="ul-tag">
                  {l.wet === 'wet' ? 'Wet' : l.wet === 'dry' ? 'Dry' : 'Unknown'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picked && (
        <div className="ul-body" aria-live="polite">
          {drill ? (
            <>
              <p className="ul-note">{drill.headline}</p>
              {drill.close[0] ? (
                <p className="ul-note">
                  The pipe path is lit up. {drill.question} {drill.effect}
                  {drill.alternatives.length > 0 &&
                    (drill.alternatives.length === 1
                      ? ' Another valve on the way also stops it.'
                      : ` ${drill.alternatives.length} other valves on the way also stop it.`)}
                </p>
              ) : (
                <p className="ul-warn">No valve is drawn between this sensor and the supply.</p>
              )}
              <button
                type="button"
                className="ul-btn"
                data-primary="true"
                disabled={replaying}
                onClick={() => openShutoff(leakTarget(picked))}
              >
                Review shut-off...
              </button>
            </>
          ) : (
            <p className="ul-warn">
              No water pipe is drawn near this sensor, so there is no path to show.
            </p>
          )}
        </div>
      )}
      {valves.length > 0 && (
        <ul className="ul-list" aria-label="Valves">
          {valves.map((v) => {
            const fixtures = served.served.find((s) => s.valve === v.itemId)?.fixtures ?? [];
            return (
              <li key={v.itemId} className="ul-row" style={{ cursor: 'default' }}>
                <i className="ul-dot" style={{ background: valveTone(v.state) }} />
                <span className="ul-main">
                  {v.label}
                  <small>
                    {v.room ?? 'Not in a room'}
                    {!v.entity && ' · not linked, operate by hand'}
                    {fixtures.length > 0 &&
                      ` · stops ${fixtures.slice(0, 4).join(', ')}${fixtures.length > 4 ? '...' : ''}`}
                  </small>
                </span>
                <span className="ul-tag">{STATE_TEXT[v.state]}</span>
              </li>
            );
          })}
        </ul>
      )}
      {served.unserved.length > 0 && (
        <p className="ul-note">
          No pipe is drawn to: {served.unserved.slice(0, 5).join(', ')}
          {served.unserved.length > 5 ? '...' : ''}.
        </p>
      )}
    </div>
  );
}
