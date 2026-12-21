'use client';
import { useEffect, useRef } from 'react';
import HudPanel from '@/core/components/ui/hud-panel';
import MonoLabel from '@/core/components/ui/mono-label';
import PanelState from '@/core/components/ui/panel-state';
import { useHaStatus } from '@/features/devices/application/use-ha-status';
import Segmented from '@/core/components/ui/segmented';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { useActivityGlyphs } from '@/features/health/application/use-activity-glyphs';
import { useHealthUi } from '@/features/health/application/health-ui.store';
import ActivityGlyph, { ACTIVITY_LABEL } from '@/features/health/presentation/activity-glyph';
import type { ActivityWord } from '@/features/health/domain/health-metrics.constants';
import { useOccupancyUi } from '@/features/occupancy/application/occupancy-ui.store';
import { useOccupancySettings } from '@/features/occupancy/application/occupancy.store';
import { useOccupancy } from '@/features/occupancy/application/use-occupancy';
import {
  HOLD,
  PRIVACY,
  type Hold,
  type Occupant,
  type Privacy,
} from '@/features/occupancy/domain/occupancy.model';
import { countLines, lineOf } from '@/features/occupancy/domain/occupancy.utils';
import { usePresenceView } from '@/features/presence/application/use-presence-view';
import { fmtWhen } from '@/features/replay/domain/timeline.utils';
import '@/features/presence/presentation/people.css';
import './occupancy.css';

const PRIVACY_LABEL: Record<Privacy, string> = { names: 'Names', counts: 'Counts only' };
const HOLD_LABEL: Record<Hold, string> = { short: 'Short', normal: 'Normal', long: 'Long' };

const sure = (c: number): string => (c >= 0.7 ? 'sure' : c >= 0.4 ? 'probably' : 'a guess');

function Row({ o, now, activity }: { o: Occupant; now: number; activity?: ActivityWord }) {
  return (
    <li className="occ-row">
      <span className="occ-line">{lineOf(o, now)}</span>
      {activity && activity !== 'unknown' && (
        <span className="occ-sure">
          <ActivityGlyph word={activity} size={13} /> {ACTIVITY_LABEL[activity]}
        </span>
      )}
      {o.kind === 'person' && o.entity && (
        <button
          type="button"
          className="lb-edit"
          aria-label={`Health of ${o.name ?? 'this person'}`}
          title="Health"
          onClick={() => {
            useOccupancyUi.getState().setOpen(false);
            useHealthUi.getState().show(o.entity);
          }}
        >
          Health
        </button>
      )}
      <span className="occ-sure" data-level={sure(o.confidence)}>
        {sure(o.confidence)}
      </span>
      {o.evidence.length > 0 && (
        <details className="occ-why">
          <summary>Why?</summary>
          <ul>
            {o.evidence.map((e) => (
              <li key={e.text}>{e.text}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/**
 * Who is where, in words: the fused figures with the evidence behind each, the privacy switch (names or counts only, and who never shows a name) and how long a quiet
 * room stays occupied. In a replay it describes the moment on screen. Every change applies at once and is saved on this device.
 */
export default function OccupancySheet() {
  const close = () => useOccupancyUi.getState().setOpen(false);
  const root = useRef<HTMLDivElement>(null);
  const house = useOccupancy();
  const ha = useHaStatus();
  const people = usePresenceView();
  const activity = useActivityGlyphs();
  const privacy = useOccupancySettings((s) => s.privacy);
  const hold = useOccupancySettings((s) => s.hold);
  const anonymous = useOccupancySettings((s) => s.anonymous);

  useRestoreFocus();
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && useOccupancyUi.getState().setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="ppl-scrim"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Who is where"
      onPointerDown={(e) => e.target === e.currentTarget && close()}
    >
      <HudPanel
        title="Who is where"
        meta={house.past ? `replay ${fmtWhen(house.now)}` : 'from the sensors'}
        onClose={close}
        className="ppl"
      >
        <div className="ppl-body">
          {privacy === 'counts' ? (
            <ul className="occ-list" aria-label="People per room">
              {countLines(house.occupants).map((l) => (
                <li key={l} className="occ-row">
                  <span className="occ-line">{l}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="occ-list" aria-label="People">
              {house.occupants.map((o) => (
                <Row
                  key={o.id}
                  o={o}
                  now={house.now}
                  activity={o.entity ? activity[o.entity] : undefined}
                />
              ))}
            </ul>
          )}
          <PanelState
            loading={house.occupants.length === 0 && ha.loading}
            label="Loading who is where"
            error={house.occupants.length === 0 ? ha.error : null}
            errorTitle="Could not load who is where"
            onRetry={ha.retry}
            still="Your plan and settings still work."
            empty={house.occupants.length === 0}
            emptyTitle="Nobody is seen"
            emptyText="A room counts as occupied while a presence or motion sensor in it is on, and for a while after."
          />
          <div className="ppl-card">
            <div className="ppl-master">
              <MonoLabel>Privacy</MonoLabel>
              <Segmented
                label="Privacy"
                value={privacy}
                options={PRIVACY}
                format={(o) => PRIVACY_LABEL[o]}
                onChange={(o) => useOccupancySettings.getState().setPrivacy(o)}
              />
            </div>
            <p className="hint">
              Counts only draws everybody as a grey silhouette and lists only how many are in each
              room. Nothing leaves this device either way.
            </p>
            {privacy === 'names' &&
              people.map((p) => (
                <label key={p.entity} className="occ-opt">
                  <input
                    type="checkbox"
                    checked={anonymous.includes(p.entity)}
                    onChange={(e) =>
                      useOccupancySettings.getState().setAnonymous(p.entity, e.target.checked)
                    }
                  />
                  <span>Never show {p.name} by name</span>
                </label>
              ))}
          </div>
          <div className="ppl-card">
            <div className="ppl-master">
              <MonoLabel>How long a quiet room stays occupied</MonoLabel>
              <Segmented
                label="Hold time"
                value={hold}
                options={HOLD}
                format={(o) => HOLD_LABEL[o]}
                onChange={(o) => useOccupancySettings.getState().setHold(o)}
              />
            </div>
            <p className="hint">
              A motion sensor cannot see somebody sitting still, so a room keeps its figure for a
              few minutes after the last movement and the figure fades. Radar sensors let go within
              seconds. Longer keeps figures longer.
            </p>
          </div>
        </div>
      </HudPanel>
    </div>
  );
}
