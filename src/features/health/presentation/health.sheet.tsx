'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import Segmented from '@/core/components/ui/segmented';
import { useVp } from '@/core/hooks/use-vp';
import { useDisplay } from '@/core/lib/display.store';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { useHaStatus } from '@/features/devices/application/use-ha-status';
import { useHealthUi } from '@/features/health/application/health-ui.store';
import { useHealthSettings } from '@/features/health/application/health.store';
import { useHealth } from '@/features/health/application/use-health';
import { HEALTH_FOOTNOTE } from '@/features/health/domain/health-metrics.constants';
import { personTrends } from '@/features/health/domain/health-person-trends.utils';
import { healthAllowed, valuesHidden } from '@/features/health/domain/health-privacy.utils';
import type { UnitSystem } from '@/features/health/domain/health.model';
import { useOccupancySettings } from '@/features/occupancy/application/occupancy.store';
import { useStore } from '@/features/plans/application/plans.store';
import { fmtWhen } from '@/features/replay/domain/timeline.utils';
import '@/features/presence/presentation/people.css';
import './health.css';
import HealthPersonSection from './health-person-section';

const UNITS: readonly UnitSystem[] = ['metric', 'imperial'];

/**
 * Health of the people in the home, from the phones' Apple Health (and Health Connect) sensors and any other health sensor Home Assistant has. Read only: nothing is written anywhere and
 * no value is stored; every number is read live from Home Assistant and its history. Off on guest links, the wall display and the mobile dashboards; hidden behind a tap on a kiosk.
 * In a replay it shows that moment. Opened from Tools, the palette and a person in Who is where.
 */
export default function HealthPanel() {
  const close = () => useHealthUi.getState().close();
  const focus = useHealthUi((s) => s.focus);
  const root = useRef<HTMLDivElement>(null);
  const { kiosk } = useVp();
  const counts = useOccupancySettings((s) => s.privacy === 'counts');
  const allowed = healthAllowed({ kiosk, counts });
  const view = useHealth(allowed);
  const states = useStore((s) => s.states);
  const ha = useHaStatus();
  const settings = useHealthSettings();
  const hideAll = valuesHidden(settings, { kiosk });
  const [revealed, setRevealed] = useState<string[]>([]);
  const idle = useDisplay((s) => s.idle);
  useEffect(() => {
    if (idle) useHealthUi.getState().close(); // the screensaver or the wall display takes over: health goes away with it
  }, [idle]);

  useRestoreFocus();
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useHealthUi.getState().close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const bundle = view.series.bundle?.series;
  const trends = useMemo(
    () =>
      view.people.map((p) =>
        personTrends(
          p.health,
          bundle ?? {},
          Object.fromEntries(p.summary.rings.map((r) => [r.metric, r.goal])),
          { now: view.now, maxHr: p.prefs.maxHr },
        ),
      ),
    [view.people, bundle, view.now],
  );
  const withData = view.people.filter((p) => p.summary.found > 0);
  const without = view.people.filter((p) => p.summary.found === 0);
  const trendStatus = view.series.status;

  return (
    <div
      className="ppl-scrim"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Health"
      onPointerDown={(e) => e.target === e.currentTarget && close()}
    >
      <HudPanel
        title="Health"
        meta={view.past ? `replay ${fmtWhen(view.now)}` : 'from the phones'}
        onClose={close}
        className="ppl hlt"
      >
        <div className="ppl-body">
          {!allowed ? (
            <div className="ppl-card">
              <p>
                Health is hidden while Who is where shows counts only, because it would name people.
              </p>
              <button
                type="button"
                className="btn"
                onClick={() => useOccupancySettings.getState().setPrivacy('names')}
              >
                Show names again
              </button>
            </div>
          ) : (
            <>
              <div className="ppl-card hlt-controls">
                <label className="hlt-opt">
                  <input
                    type="checkbox"
                    checked={hideAll}
                    onChange={(e) => {
                      useHealthSettings.getState().setHideValues(e.target.checked);
                      setRevealed([]);
                    }}
                  />
                  <span>Hide values until tapped</span>
                </label>
                <div className="ppl-master">
                  <span className="eyebrow">Units</span>
                  <Segmented
                    label="Units"
                    value={settings.units}
                    options={UNITS}
                    format={(u) => (u === 'metric' ? 'Metric' : 'Imperial')}
                    onChange={(u) => useHealthSettings.getState().setUnits(u)}
                  />
                </div>
                <p className="hint">
                  Values are read live from Home Assistant and are never stored by Doshy. They are
                  not shown on guest links, the wall display or mobile dashboards.{' '}
                  {kiosk ? 'This is a kiosk, so values start hidden.' : ''}
                </p>
              </div>
              <PanelState
                loading={view.people.length === 0 && ha.loading}
                label="Loading health"
                error={view.people.length === 0 ? ha.error : null}
                errorTitle="Could not load health"
                onRetry={ha.retry}
                still="Your plan and settings still work."
                empty={view.people.length === 0 && view.optedOut.length === 0}
                emptyTitle="Nobody to show"
                emptyText="Home Assistant has no person yet. Add people in Home Assistant, then turn on the health sensors in the Companion app."
              >
                {view.loadingPast && (
                  <p className="hlt-note" role="status">
                    Loading that moment
                  </p>
                )}
                {view.registryFailed && (
                  <p className="hlt-note">
                    The device list of Home Assistant could not be read, so sensors are matched by
                    name. That is usually enough.
                  </p>
                )}
                {[...withData, ...without].map((p) => {
                  const i = view.people.indexOf(p);
                  const hidden = hideAll && !revealed.includes(p.health.person.entity);
                  return (
                    <HealthPersonSection
                      key={p.health.person.entity}
                      person={p}
                      trend={{
                        trends: trends[i] ?? {},
                        status: trendStatus,
                        retry: view.series.retry,
                      }}
                      unassigned={view.unassigned}
                      states={states}
                      hidden={hidden}
                      onReveal={() => setRevealed([...revealed, p.health.person.entity])}
                      focused={focus === p.health.person.entity}
                    />
                  );
                })}
              </PanelState>
              {view.optedOut.length > 0 && (
                <div className="ppl-card">
                  <span className="eyebrow">Hidden</span>
                  {view.optedOut.map((p) => (
                    <div key={p.entity} className="hlt-actions">
                      <span>{p.name}</span>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => useHealthSettings.getState().setShow(p.entity, true)}
                      >
                        Show {p.name}'s health
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
          <p className="hlt-foot">{HEALTH_FOOTNOTE}</p>
        </div>
      </HudPanel>
    </div>
  );
}
