'use client';
import { METRIC_BY_ID, METRICS } from '@/features/health/domain/health-metrics.constants';
import type { Confidence, MetricId, PersonHealth } from '@/features/health/domain/health.model';

const CONFIDENCE: Record<Confidence, string> = {
  high: 'sure',
  medium: 'likely',
  low: 'a guess',
  manual: 'your choice',
};

/** The sensors a person usually has, to say which are missing. */
const WANTED: readonly MetricId[] = [
  'steps',
  'heart_rate',
  'resting_heart_rate',
  'hrv',
  'sleep',
  'active_energy',
  'exercise',
  'weight',
  'spo2',
];

/** Where the missing ones come from, in the words of the docs: nothing here is invented, each line is a real way to get the data into Home Assistant. */
export function HowToGet() {
  return (
    <ul className="hlt-how">
      <li>
        <strong>iPhone, Home Assistant Companion app:</strong> Settings, Companion app, Sensors,
        Apple Health Sensors. Every sensor is off until you turn it on; then allow access in the
        Health screen. A sensor that stays unavailable has no data or no access (Apple does not tell
        the app which).
      </li>
      <li>
        <strong>Android:</strong> the Companion app has Health Connect sensors (Manage sensors).
      </li>
      <li>
        <strong>Anything else:</strong> an integration such as Withings, Oura, Garmin Connect or
        Fitbit, or the Health Auto Export app posting to Home Assistant. Doshy finds them by name;
        choose the sensor below when it cannot tell whose it is.
      </li>
    </ul>
  );
}

/** "What Doshy found": every sensor chosen for this person, how sure Doshy is and why (no values), what is missing and how to get it. */
export default function HealthFound({ health, name }: { health: PersonHealth; name: string }) {
  const found = METRICS.flatMap((d) => health.metrics[d.id] ?? []);
  const missing = WANTED.filter((id) => !health.metrics[id]);
  return (
    <details className="hlt-details">
      <summary>What Doshy found</summary>
      <div className="hlt-details-body">
        {health.trackers.length > 0 && (
          <p className="hlt-note">Phone: {health.trackers.join(', ')}</p>
        )}
        {found.length === 0 ? (
          <p className="hlt-note">Nothing yet for {name}.</p>
        ) : (
          <ul className="hlt-found">
            {found.map((m) => (
              <li key={m.metric}>
                <span className="hlt-found-name">{METRIC_BY_ID[m.metric].label}</span>
                <code className="hlt-id">{m.entity}</code>
                <span
                  className="hlt-sure"
                  data-level={
                    m.confidence === 'high' || m.confidence === 'manual' ? 'sure' : undefined
                  }
                >
                  {CONFIDENCE[m.confidence]}
                  {m.available ? '' : ', no reading'}
                </span>
                <span className="hlt-note">{m.why}</span>
              </li>
            ))}
          </ul>
        )}
        {missing.length > 0 && (
          <p className="hlt-note">
            Not found: {missing.map((id) => METRIC_BY_ID[id].label.toLowerCase()).join(', ')}.
          </p>
        )}
        {missing.length > 0 && <HowToGet />}
      </div>
    </details>
  );
}
