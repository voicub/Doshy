'use client';
import { useMemo, useState } from 'react';
import { useHealthSettings } from '@/features/health/application/health.store';
import { METRICS, METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import type {
  HealthStates,
  MetricId,
  MetricMatch,
  PersonHealth,
} from '@/features/health/domain/health.model';

const AUTO = '__auto';
const NONE = '__none';
const OTHER = '__other';
const COMMON: readonly MetricId[] = [
  'steps',
  'distance',
  'floors',
  'exercise',
  'active_energy',
  'heart_rate',
  'resting_heart_rate',
  'hrv',
  'sleep',
  'weight',
  'spo2',
];
const ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

function Row({
  person,
  metric,
  health,
  unassigned,
  states,
  listId,
}: {
  person: string;
  metric: MetricId;
  health: PersonHealth;
  unassigned: readonly MetricMatch[];
  states: HealthStates;
  listId: string;
}) {
  const choice = useHealthSettings((s) => s.overrides[person]?.[metric]);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');
  const options = [
    ...health.candidates.filter((m) => m.metric === metric),
    ...unassigned.filter((m) => m.metric === metric),
  ];
  const auto = health.candidates.find((m) => m.metric === metric);
  const known = typeof choice === 'string' && options.some((o) => o.entity === choice);
  const value = typing
    ? OTHER
    : choice === undefined
      ? AUTO
      : choice === null
        ? NONE
        : known
          ? choice
          : OTHER;
  const set = useHealthSettings.getState().setOverride;

  return (
    <div className="hlt-map-row">
      <label className="hlt-map-label" htmlFor={`${listId}-${metric}`}>
        {METRIC_BY_ID[metric].label}
      </label>
      <select
        id={`${listId}-${metric}`}
        className="ppl-select"
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setError('');
          setTyping(v === OTHER);
          if (v === AUTO) set(person, metric, undefined);
          else if (v === NONE) set(person, metric, null);
          else if (v !== OTHER) set(person, metric, v);
        }}
      >
        <option value={AUTO}>Automatic: {auto ? auto.entity : 'nothing found'}</option>
        <option value={NONE}>Do not use anything</option>
        {options.map((o) => (
          <option key={o.entity} value={o.entity}>
            {o.entity}
            {health.candidates.includes(o) ? '' : ' (not tied to anybody)'}
            {o.available ? '' : ' (no reading)'}
          </option>
        ))}
        <option value={OTHER}>
          {typeof choice === 'string' && !known ? choice : 'Another sensor...'}
        </option>
      </select>
      {value === OTHER && (
        <input
          className="ppl-letter hlt-map-input"
          list={listId}
          placeholder="sensor.name"
          aria-label={`Sensor for ${METRIC_BY_ID[metric].label}`}
          defaultValue={typeof choice === 'string' && !known ? choice : ''}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (!v) return;
            if (!ID.test(v) || !states[v])
              return setError('Home Assistant has no sensor with that id');
            setError('');
            setTyping(false);
            set(person, metric, v);
          }}
        />
      )}
      {error && (
        <span className="hlt-note" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/**
 * "Choose sensors": for each metric, keep the automatic choice, use nothing, pick one of the sensors Doshy found (also the ones that could not be tied to anybody) or type another
 * sensor id. Saved on this device with the other health settings; it changes nothing in Home Assistant.
 */
export default function HealthMappingEditor({
  health,
  unassigned,
  states,
}: {
  health: PersonHealth;
  unassigned: readonly MetricMatch[];
  states: HealthStates;
}) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const person = health.person.entity;
  const listId = `hlt-sensors-${person.slice(person.indexOf('.') + 1)}`;
  const sensors = useMemo(
    () =>
      open
        ? Object.keys(states)
            .filter((k) => k.startsWith('sensor.') || k.startsWith('hae.'))
            .sort()
        : [],
    [open, states],
  );
  const overrides = useHealthSettings((s) => s.overrides[person]);
  const ids = METRICS.filter(
    (m) =>
      m.group !== 'phone' &&
      (all || COMMON.includes(m.id) || health.metrics[m.id] || overrides?.[m.id] !== undefined),
  ).map((m) => m.id);
  return (
    <details className="hlt-details" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Choose sensors</summary>
      {open && (
        <div className="hlt-details-body">
          <p className="hlt-note">
            Pick the sensor for each reading, or leave Automatic. This only changes what Doshy
            shows; nothing is written to Home Assistant.
          </p>
          {ids.map((id) => (
            <Row
              key={id}
              person={person}
              metric={id}
              health={health}
              unassigned={unassigned}
              states={states}
              listId={listId}
            />
          ))}
          <datalist id={listId}>
            {sensors.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <div className="hlt-actions">
            <button type="button" className="btn" onClick={() => setAll(!all)}>
              {all ? 'Fewer readings' : 'More readings'}
            </button>
            {overrides && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  for (const id of Object.keys(overrides) as MetricId[])
                    useHealthSettings.getState().setOverride(person, id, undefined);
                }}
              >
                Back to automatic
              </button>
            )}
          </div>
        </div>
      )}
    </details>
  );
}
