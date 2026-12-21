'use client';
import { useHealthSettings } from '@/features/health/application/health.store';
import { goalFromInput, goalInput, goalToInput } from '@/features/health/domain/health-goals.utils';
import { DEFAULT_MAX_HR, METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import type { HealthSummary } from '@/features/health/domain/health-summary.utils';
import type { MetricId, UnitSystem } from '@/features/health/domain/health.model';

const GOALS: readonly MetricId[] = [
  'steps',
  'active_energy',
  'exercise',
  'stand_hours',
  'floors',
  'distance',
  'sleep',
  'water',
];

/**
 * Daily goals per person and the highest heart rate the bands are drawn against. Empty means "use the phone's own goal, else the usual one" (shown as the placeholder).
 * Goals are display ranges for the rings and streaks, never advice.
 */
export default function HealthGoalsEditor({
  summary,
  system,
  maxHr,
}: {
  summary: HealthSummary;
  system: UnitSystem;
  maxHr?: number;
}) {
  const person = summary.person.entity;
  const goals = useHealthSettings((s) => s.people[person]?.goals) ?? {};
  const set = useHealthSettings.getState();
  return (
    <details className="hlt-details">
      <summary>Goals</summary>
      <div className="hlt-details-body">
        {GOALS.map((id) => {
          const unit = goalInput(id, system)?.unit ?? '';
          const ring = summary.rings.find((r) => r.metric === id);
          const own = goals[id];
          return (
            <label key={id} className="hlt-map-row">
              <span className="hlt-map-label">{METRIC_BY_ID[id].label}</span>
              <input
                className="ppl-letter hlt-goal-input"
                inputMode="decimal"
                defaultValue={own ? goalToInput(id, own, system) : ''}
                placeholder={
                  ring
                    ? String(goalToInput(id, ring.goal, system))
                    : String(goalToInput(id, METRIC_BY_ID[id].goal ?? 0, system) || '')
                }
                aria-label={`${METRIC_BY_ID[id].label} goal in ${unit}`}
                onBlur={(e) => set.setGoal(person, id, goalFromInput(id, e.target.value, system))}
              />
              <span className="hlt-note">{unit}</span>
            </label>
          );
        })}
        <label className="hlt-map-row">
          <span className="hlt-map-label">Highest heart rate</span>
          <input
            className="ppl-letter hlt-goal-input"
            inputMode="numeric"
            defaultValue={maxHr ?? ''}
            placeholder={String(DEFAULT_MAX_HR)}
            aria-label="Highest heart rate in beats per minute"
            onBlur={(e) =>
              set.setMaxHr(person, e.target.value.trim() ? Number(e.target.value) : null)
            }
          />
          <span className="hlt-note">bpm</span>
        </label>
        <p className="hlt-note">
          Leave a field empty to use the phone's goal or the usual one. These set the rings and
          streaks only.
        </p>
      </div>
    </details>
  );
}
