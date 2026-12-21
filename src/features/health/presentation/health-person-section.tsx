'use client';
import { useEffect, useRef, type CSSProperties } from 'react';
import { useHealthSettings } from '@/features/health/application/health.store';
import type { HealthPerson } from '@/features/health/application/use-health';
import { formatAge } from '@/features/health/domain/health-format.utils';
import {
  TREND_METRICS,
  type MetricTrend,
} from '@/features/health/domain/health-person-trends.utils';
import type { HealthStates, MetricId, MetricMatch } from '@/features/health/domain/health.model';
import { METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import ActivityGlyph, { ACTIVITY_LABEL } from './activity-glyph';
import HealthFound, { HowToGet } from './health-found';
import HealthGoalsEditor from './health-goals-editor';
import HealthMappingEditor from './health-mapping-editor';
import HealthRings from './health-ring';
import HealthSleepCard from './health-sleep-card';
import HealthTiles from './health-tiles';
import HealthTrends from './health-trends';

const HEALTH_ONLY: readonly MetricId[] = [
  'heart_rate',
  'resting_heart_rate',
  'hrv',
  'sleep',
  'active_energy',
  'exercise',
  'weight',
  'spo2',
];

type TrendState = {
  trends: Partial<Record<MetricId, MetricTrend>>;
  status: 'idle' | 'loading' | 'ready' | 'error';
  retry: () => void;
};

/** One person: who and how fresh, the rings, the readings, last night, the trends, and the choices (goals, sensors, opt-out). Empty states say exactly what is missing. */
export default function HealthPersonSection({
  person,
  trend,
  unassigned,
  states,
  hidden,
  onReveal,
  focused,
}: {
  person: HealthPerson;
  trend: TrendState;
  unassigned: readonly MetricMatch[];
  states: HealthStates;
  hidden: boolean;
  onReveal: () => void;
  focused: boolean;
}) {
  const { health, summary, prefs } = person;
  const name = health.person.name;
  const system = useHealthSettings((s) => s.units);
  const imperial = system === 'imperial';
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'start' });
  }, [focused]);
  const f = summary.freshness;
  const goals = Object.fromEntries(summary.rings.map((r) => [r.metric, r.goal]));
  const silent = summary.unavailable.length > 0 && summary.live === 0;
  const lacksHealth = !HEALTH_ONLY.some((id) => summary.readings[id]);
  const trendable = TREND_METRICS.some((id) => summary.readings[id]?.available);

  return (
    <section
      ref={ref}
      className="ppl-card hlt-person"
      style={{ '--pc': person.color } as CSSProperties}
      aria-label={`Health of ${name}`}
    >
      <div className="ppl-top">
        <span className="ppl-badge" aria-hidden>
          {person.letter}
        </span>
        <div className="ppl-who">
          <strong>{name}</strong>
          <span className="hlt-sub">
            {summary.activity && summary.activity !== 'unknown' && !hidden && (
              <>
                <ActivityGlyph word={summary.activity} /> {ACTIVITY_LABEL[summary.activity]}
                {' \u00b7 '}
              </>
            )}
            {summary.found === 0
              ? 'no health sensors found'
              : f.ageMs === null
                ? 'no report yet'
                : `phone ${formatAge(f.ageMs)}`}
            {!hidden && f.battery !== null && `, battery ${Math.round(f.battery)}%`}
          </span>
        </div>
        {hidden && summary.found > 0 && (
          <button type="button" className="btn" onClick={onReveal}>
            Show values
          </button>
        )}
      </div>

      {summary.found === 0 && (
        <div className="hlt-empty">
          <p>
            Doshy found no health sensors for {name}. Tell it which ones to use under Choose
            sensors, or get them into Home Assistant first:
          </p>
          <HowToGet />
        </div>
      )}
      {summary.unavailable.length > 0 && (
        <p className="hlt-note" role="status">
          No reading right now from{' '}
          {summary.unavailable.map((id) => METRIC_BY_ID[id].label.toLowerCase()).join(', ')}.
          {silent &&
            ' In the Companion app an Apple Health sensor stays unavailable until it has data and access.'}
        </p>
      )}
      {summary.found > 0 && lacksHealth && (
        <p className="hlt-note">
          Only motion sensors of the phone were found. For heart rate, sleep and more, turn on Apple
          Health Sensors in the Companion app (Settings, Companion app, Sensors), or see What Doshy
          found.
        </p>
      )}
      {summary.found > 0 && f.stale && !silent && (
        <p className="hlt-note" role="status">
          Nothing from the phone for {formatAge(f.ageMs).replace(' ago', '')}. iOS sends data when
          it allows; what shows may be older than the real thing.
        </p>
      )}

      <HealthRings rings={summary.rings} hidden={hidden} system={system} />
      <HealthTiles summary={summary} trends={trend.trends} hidden={hidden} imperial={imperial} />
      {summary.sleep && (
        <HealthSleepCard
          night={summary.sleep}
          trend={trend.trends.sleep}
          goal={
            summary.rings.find((r) => r.metric === 'sleep')?.goal ?? METRIC_BY_ID.sleep.goal ?? 480
          }
          hidden={hidden}
        />
      )}
      {trendable && (
        <HealthTrends
          trends={trend.trends}
          goals={goals}
          status={trend.status}
          onRetry={trend.retry}
          hidden={hidden}
          imperial={imperial}
        />
      )}

      <HealthGoalsEditor summary={summary} system={system} maxHr={prefs.maxHr} />
      <HealthFound health={health} name={name} />
      <HealthMappingEditor health={health} unassigned={unassigned} states={states} />
      <div className="hlt-actions">
        <button
          type="button"
          className="btn"
          onClick={() => useHealthSettings.getState().setShow(health.person.entity, false)}
        >
          Hide {name}'s health
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => useHealthSettings.getState().resetPerson(health.person.entity)}
        >
          Back to defaults
        </button>
      </div>
    </section>
  );
}
