'use client';
import { useState } from 'react';
import Segmented from '@/core/components/ui/segmented';
import Sparkline from '@/core/components/ui/sparkline';
import { formatBase, formatNumber } from '@/features/health/domain/health-format.utils';
import { METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import type { MetricTrend } from '@/features/health/domain/health-person-trends.utils';
import { MASK } from '@/features/health/domain/health-privacy.utils';
import type { HealthGoals, MetricId } from '@/features/health/domain/health.model';
import HealthBars from './health-bars';

const SPANS = ['7 days', '30 days'] as const;
type Span = (typeof SPANS)[number];

const ORDER: readonly MetricId[] = [
  'steps',
  'active_energy',
  'resting_heart_rate',
  'heart_rate',
  'hrv',
  'spo2',
  'weight',
];

const DRIFT_UNIT: Partial<Record<MetricId, string>> = {
  resting_heart_rate: 'bpm',
  hrv: 'ms',
  weight: 'kg',
};

function Row({
  trend,
  days,
  goal,
  hidden,
  imperial,
}: {
  trend: MetricTrend;
  days: number;
  goal?: number;
  hidden: boolean;
  imperial: boolean;
}) {
  const def = METRIC_BY_ID[trend.metric];
  const stats = days === 7 ? trend.week : trend.month;
  const cumulative = def.kind === 'cumulative' || def.kind === 'duration';
  const mean = stats.mean === null ? null : formatBase(trend.metric, stats.mean, imperial);
  const line = {
    t: trend.buckets
      .slice(-days)
      .filter((b) => b.value !== null)
      .map((b) => b.start),
    v: trend.buckets.slice(-days).flatMap((b) => (b.value === null ? [] : [b.value])),
  };
  const unit = DRIFT_UNIT[trend.metric];
  const notes: string[] = [];
  if (!hidden && stats.min !== null && stats.max !== null && stats.days > 1)
    notes.push(
      `${formatBase(trend.metric, stats.min, imperial).text} to ${formatBase(trend.metric, stats.max, imperial).text}`,
    );
  if (!hidden && trend.streak && goal && trend.streak.best > 0)
    notes.push(
      trend.streak.current > 0
        ? `goal met ${trend.streak.current} ${trend.streak.current === 1 ? 'day' : 'days'} in a row, best run ${trend.streak.best} in 30 days`
        : `best run at goal ${trend.streak.best} ${trend.streak.best === 1 ? 'day' : 'days'} in 30 days`,
    );
  if (!hidden && trend.drift?.direction && trend.drift.delta !== null && unit && days === 30)
    notes.push(
      trend.drift.direction === 'steady'
        ? 'steady'
        : `${trend.drift.direction} ${formatNumber(Math.abs(trend.drift.delta), 1)} ${unit}`,
    );
  return (
    <li className="hlt-trend" aria-label={`${def.label}, ${days} day trend`}>
      <div className="hlt-trend-head">
        <span className="eyebrow">{def.label}</span>
        <span className="numeral is-sm">
          <span className="numeral-value">{hidden || !mean ? MASK : mean.text}</span>
          {!hidden && mean?.unit ? <span className="numeral-unit">{mean.unit}</span> : null}
        </span>
        <span className="hlt-note">
          {hidden ? '' : `average of ${stats.days} ${stats.days === 1 ? 'day' : 'days'}`}
        </span>
      </div>
      {cumulative ? (
        <HealthBars
          buckets={trend.buckets}
          days={days}
          goal={goal}
          hidden={hidden}
          label={`${def.label}, daily, last ${days} days`}
        />
      ) : (
        !hidden &&
        line.v.length > 1 && (
          <Sparkline line={line} width={260} height={28} className="hlt-spark is-wide" />
        )
      )}
      {notes.length > 0 && <p className="hlt-note">{notes.join('; ')}</p>}
    </li>
  );
}

/** 7 and 30 day trends from the history layer: daily bars for totals, a hairline for readings, averages, streaks and drift in plain words. */
export default function HealthTrends({
  trends,
  goals,
  status,
  onRetry,
  hidden,
  imperial,
}: {
  trends: Partial<Record<MetricId, MetricTrend>>;
  goals: HealthGoals;
  status: 'idle' | 'loading' | 'ready' | 'error';
  onRetry: () => void;
  hidden: boolean;
  imperial: boolean;
}) {
  const [span, setSpan] = useState<Span>('7 days');
  const days = span === '7 days' ? 7 : 30;
  const rows = ORDER.flatMap((id) => (trends[id] && trends[id].month.days > 0 ? [trends[id]] : []));
  return (
    <section className="hlt-block" aria-label="Trends">
      <div className="hlt-block-head">
        <span className="eyebrow">Trends</span>
        <Segmented label="Trend span" value={span} options={SPANS} onChange={setSpan} />
      </div>
      {status === 'loading' && (
        <p className="hlt-note" role="status">
          Loading the last 30 days
        </p>
      )}
      {status === 'error' && (
        <p className="hlt-note" role="status">
          The history could not be read.{' '}
          <button type="button" className="hlt-link" onClick={onRetry}>
            Try again
          </button>
        </p>
      )}
      {status === 'ready' && !rows.length && (
        <p className="hlt-note">
          No history for these sensors yet. Home Assistant keeps about 10 days by default; sensors
          with a state class keep long-term statistics.
        </p>
      )}
      <ul className="hlt-trends">
        {rows.map((t) => (
          <Row
            key={t.metric}
            trend={t}
            days={days}
            goal={goals[t.metric]}
            hidden={hidden}
            imperial={imperial}
          />
        ))}
      </ul>
    </section>
  );
}
