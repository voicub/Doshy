'use client';
import { useMemo } from 'react';
import EmptyState from '@/core/components/ui/empty-state';
import { useKnobs } from '@/core/lib/quality.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import { CELLS, wifiView } from '@/features/utilities-layers/application/wifi-view.utils';
import { deadZones, QUALITY } from '@/features/utilities-layers/domain/wifi-grid.utils';
import { BANDS, BAND_LABEL } from '@/features/utilities-layers/domain/wifi-model.utils';
import { MIN_SAMPLES } from '@/features/utilities-layers/domain/wifi-survey.utils';
import './infra-layers.css';

/** The Wi-Fi coverage controls: the band, the rooms with a weak signal, and what the survey did to the model. */
export default function WifiPanel() {
  const plan = useStore((s) => s.plan);
  const band = useInfraUi((s) => s.band);
  const { detail } = useKnobs();
  const view = useMemo(() => wifiView(plan, band, CELLS[detail]), [plan, band, detail]);
  const rooms = view.report.flatMap((l) => l.rooms.map((r) => ({ ...r, level: l.levelName })));
  const dead = deadZones(rooms);
  const worst = [...rooms].sort((a, b) => a.mean - b.mean).slice(0, 4);
  const multi = view.report.length > 1;
  const { fit } = view;
  const open = () => {
    const s = useStore.getState();
    s.setView('plan');
    s.setTool('wifi');
  };
  return (
    <div className="ul-body">
      <div className="ul-seg" role="group" aria-label="Wi-Fi band">
        {BANDS.map((b) => (
          <button
            key={b}
            type="button"
            className="ul-btn"
            aria-pressed={band === b}
            onClick={() => useInfraUi.getState().set({ band: b })}
          >
            {BAND_LABEL[b]}
          </button>
        ))}
      </div>
      {!view.aps.length ? (
        <EmptyState
          title="No access point yet"
          text="Place a router, mesh node or ceiling access point from the Appliances catalog."
        />
      ) : (
        <>
          <p className="ul-sum">
            {view.aps.length} access point{view.aps.length === 1 ? '' : 's'}. Estimated from walls
            and distance, not measured.
          </p>
          {dead.length > 0 ? (
            <p className="ul-warn">
              Weak or dead zones:{' '}
              {dead
                .map(
                  (r) =>
                    `${r.name}${multi ? ` (${r.level})` : ''}, ${Math.round(r.weakShare * 100)}% weak`,
                )
                .join('; ')}
              .
            </p>
          ) : (
            <p className="ul-sum">No room is mostly weak.</p>
          )}
          {worst.length > 0 && (
            <ul className="ul-list" aria-label="Weakest rooms">
              {worst.map((r) => (
                <li key={r.room} className="ul-row" style={{ cursor: 'default' }}>
                  <span className="ul-main">
                    {r.name}
                    <small>
                      average {r.mean} dBm, weakest corner {r.min} dBm
                    </small>
                  </span>
                  <span className="ul-tag">{QUALITY.find((q) => q.id === r.quality)?.label}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="ul-note">
        {fit.fitted
          ? `Fitted to ${fit.count} reading${fit.count === 1 ? '' : 's'} on ${BAND_LABEL[band]}: typical error ${Math.round(fit.rmsBefore ?? 0)} dB before, ${Math.round(fit.rmsAfter ?? 0)} dB after.`
          : fit.count > 0
            ? `${fit.count} reading${fit.count === 1 ? '' : 's'} on ${BAND_LABEL[band]}; add ${MIN_SAMPLES - fit.count > 0 ? MIN_SAMPLES - fit.count : 0} more to calibrate.`
            : `Walk around with your phone and record its signal (at least ${MIN_SAMPLES} readings) to calibrate the estimate.`}
      </p>
      <button type="button" className="ul-btn" onClick={open}>
        Record signal readings...
      </button>
    </div>
  );
}
