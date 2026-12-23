'use client';
import { useMemo, useState } from 'react';
import PanelState from '@/core/components/ui/panel-state';
import { plainError } from '@/core/utils/plain-error.utils';
import { useTwin } from '@/features/twin-sync/application/twin.store';
import type {
  Category,
  Finding,
  FixAction,
  HealthPart,
} from '@/features/twin-sync/domain/twin-finding.model';
import TwinFindingCard from './twin-finding-card';

const GROUPS: { id: Category; title: string }[] = [
  { id: 'bindings', title: 'Links to Home Assistant' },
  { id: 'sensors', title: 'Sensors' },
  { id: 'rooms', title: 'Rooms and areas' },
  { id: 'coverage', title: 'Devices missing from the plan' },
];

function Bar({ part }: { part: HealthPart }) {
  const pct = Math.round(part.ratio * 100);
  return (
    <li className="tw-part">
      <div className="tw-part-head">
        <span>{part.label}</span>
        <span>{pct}%</span>
      </div>
      <div
        className="tw-bar"
        role="progressbar"
        aria-label={part.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <i style={{ transform: `scaleX(${part.ratio})` }} />
      </div>
      <small>{part.text}</small>
    </li>
  );
}

type Props = {
  onFix: (actions: FixAction[], done: string) => void;
  onShow: (f: Finding) => void;
  onOpenMaintenance: () => void;
  onOpenHealth: () => void;
  onOpenRack?: (rackId: string) => void;
};

export default function TwinHealthTab({
  onFix,
  onShow,
  onOpenMaintenance,
  onOpenHealth,
  onOpenRack,
}: Props) {
  const { report, status, error, load, recompute } = useTwin();
  const [showQuiet, setShowQuiet] = useState(false);
  const restore = useTwin((s) => s.restore);
  const grouped = useMemo(
    () =>
      GROUPS.map((g) => ({
        ...g,
        list: report?.findings.filter((f) => f.category === g.id) ?? [],
      })).filter((g) => g.list.length),
    [report],
  );
  if (!report)
    return (
      <PanelState
        loading={status !== 'error'}
        label="Reading Home Assistant"
        error={status === 'error' ? error || true : null}
        errorTitle="Could not read Home Assistant"
        errorText={plainError(error, 'Home Assistant could not be read.')}
        still="Your plan and furniture still work."
        onRetry={() => void load(true)}
      />
    );
  const { health } = report;
  return (
    <>
      <section className="tw-score" aria-label="Twin health score">
        <div
          className="tw-number"
          data-band={
            health.score === null
              ? 'none'
              : health.score >= 90
                ? 'good'
                : health.score >= 70
                  ? 'ok'
                  : 'low'
          }
        >
          {health.score === null ? '-' : health.score}
          <small>/100</small>
        </div>
        <div>
          <strong>{health.headline}</strong>
          <p className="field-note">
            How well the plan matches Home Assistant: links that work, devices on the plan, rooms
            matched to areas, sensors that report.
          </p>
        </div>
      </section>
      {health.parts.length > 0 && (
        <ul className="tw-parts">
          {health.parts.map((p) => (
            <Bar key={p.id} part={p} />
          ))}
        </ul>
      )}
      <div className="tw-bar-row">
        <button
          className="btn"
          onClick={() => {
            void load(true);
            recompute();
          }}
        >
          Check again
        </button>
        <button className="btn" onClick={onOpenHealth}>
          Open Home health
        </button>
      </div>
      {grouped.length === 0 && health.score !== null && (
        <p className="tw-clear" role="status">
          Nothing to fix right now.
        </p>
      )}
      {grouped.map((g) => {
        const bulk = g.list.flatMap((f) =>
          f.fixes
            .filter((x) => x.bulk)
            .slice(0, 1)
            .map((x) => x.action),
        );
        return (
          <details key={g.id} className="tw-group" open={g.id !== 'coverage' || g.list.length < 6}>
            <summary>
              {g.title} <span className="tw-count">{g.list.length}</span>
            </summary>
            {bulk.length > 1 && (
              <button
                className="btn tw-bulk"
                onClick={() => onFix(bulk, `Fixed ${bulk.length} things`)}
              >
                Fix all {bulk.length}
              </button>
            )}
            <button
              className="btn tw-bulk"
              onClick={() =>
                onFix(
                  [{ type: 'snooze', ids: g.list.map((f) => f.id), days: 7 }],
                  `Snoozed ${g.list.length} for 7 days`,
                )
              }
            >
              Snooze all for 7 days
            </button>
            <ul className="tw-list">
              {g.list.map((f) => (
                <TwinFindingCard
                  key={f.id}
                  finding={f}
                  onFix={onFix}
                  onShow={onShow}
                  onOpenMaintenance={onOpenMaintenance}
                  onOpenRack={onOpenRack}
                  onRestore={restore}
                />
              ))}
            </ul>
          </details>
        );
      })}
      {report.quiet.length > 0 && (
        <section className="tw-quiet">
          <button className="btn" aria-expanded={showQuiet} onClick={() => setShowQuiet((v) => !v)}>
            {showQuiet ? 'Hide' : 'Show'} {report.quiet.length} ignored or snoozed
          </button>
          {showQuiet && (
            <ul className="tw-list">
              {report.quiet.map((f) => (
                <TwinFindingCard
                  key={f.id}
                  finding={f}
                  quiet
                  onFix={onFix}
                  onShow={onShow}
                  onOpenMaintenance={onOpenMaintenance}
                  onOpenRack={onOpenRack}
                  onRestore={restore}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
