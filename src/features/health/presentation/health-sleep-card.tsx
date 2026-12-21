'use client';
import {
  formatClock,
  formatMinutes,
  formatNumber,
} from '@/features/health/domain/health-format.utils';
import { METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import type { MetricTrend } from '@/features/health/domain/health-person-trends.utils';
import { MASK } from '@/features/health/domain/health-privacy.utils';
import type { SleepNight } from '@/features/health/domain/health-summary.utils';
import HealthBars from './health-bars';

const STAGES = [
  { key: 'deep', label: 'Deep' },
  { key: 'core', label: 'Core' },
  { key: 'rem', label: 'REM' },
  { key: 'awake', label: 'Awake' },
] as const;

/** Last night: the time asleep, the stages as one hairline bar with their minutes, bedtime and wake time, and the last week's nights. */
export default function HealthSleepCard({
  night,
  trend,
  goal,
  hidden,
}: {
  night: SleepNight;
  trend?: MetricTrend;
  goal: number;
  hidden: boolean;
}) {
  const parts = STAGES.flatMap((s) =>
    night.stages[s.key] ? [{ ...s, min: night.stages[s.key] as number }] : [],
  );
  const total = parts.reduce((a, p) => a + p.min, 0);
  const span =
    night.start !== null && night.end !== null
      ? `${formatClock(night.start)} to ${formatClock(night.end)}`
      : null;
  return (
    <section className="hlt-block" aria-label="Sleep">
      <div className="hlt-block-head">
        <span className="eyebrow">Sleep, last night</span>
        {!hidden && span && <span className="hlt-note">{span}</span>}
      </div>
      <div className="hlt-sleep-top">
        <span className="numeral">
          <span className="numeral-value">
            {hidden || night.asleepMin === null ? MASK : formatMinutes(night.asleepMin)}
          </span>
        </span>
        {!hidden && night.asleepMin !== null && (
          <span className="hlt-note">goal {formatMinutes(goal)}</span>
        )}
        {!hidden && night.score !== null && (
          <span className="hlt-note">score {formatNumber(night.score)}</span>
        )}
        {!hidden && night.inBedMin !== null && (
          <span className="hlt-note">in bed {formatMinutes(night.inBedMin)}</span>
        )}
      </div>
      {!hidden && total > 0 && (
        <>
          <div
            className="hlt-stagebar"
            role="img"
            aria-label={`Sleep stages: ${parts.map((p) => `${p.label} ${formatMinutes(p.min)}`).join(', ')}`}
          >
            {parts.map((p) => (
              <i key={p.key} data-stage={p.key} style={{ flexGrow: p.min }} />
            ))}
          </div>
          <ul className="hlt-legend">
            {parts.map((p) => (
              <li key={p.key} data-stage={p.key}>
                <i aria-hidden />
                {p.label} {formatMinutes(p.min)}
              </li>
            ))}
          </ul>
        </>
      )}
      {trend && (
        <HealthBars
          buckets={trend.buckets}
          goal={goal}
          hidden={hidden}
          label={`${METRIC_BY_ID.sleep.label}, the last 7 nights`}
        />
      )}
    </section>
  );
}
