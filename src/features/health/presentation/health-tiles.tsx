'use client';
import Sparkline from '@/core/components/ui/sparkline';
import {
  formatAge,
  formatMinutes,
  formatNumber,
  formatReading,
} from '@/features/health/domain/health-format.utils';
import {
  HR_ZONE_LABELS,
  METRIC_BY_ID,
  RING_METRICS,
} from '@/features/health/domain/health-metrics.constants';
import type { MetricTrend } from '@/features/health/domain/health-person-trends.utils';
import { MASK } from '@/features/health/domain/health-privacy.utils';
import type { HealthSummary } from '@/features/health/domain/health-summary.utils';
import type { MetricId } from '@/features/health/domain/health.model';

/** The metrics drawn as tiles (the rings, the sleep card, the goals and the phone have their own place), in reading order. */
const TILES: readonly MetricId[] = [
  'heart_rate',
  'resting_heart_rate',
  'walking_heart_rate',
  'hrv',
  'vo2_max',
  'spo2',
  'respiratory_rate',
  'blood_pressure_systolic',
  'body_temperature',
  'basal_temperature',
  'blood_glucose',
  'weight',
  'body_fat',
  'lean_mass',
  'resting_energy',
  'pace',
  'cadence',
  'workout',
];
const RING_IDS = RING_METRICS.map((r) => r.id);

function Tile({
  label,
  text,
  unit,
  note,
  line,
  hidden,
  wide,
}: {
  label: string;
  text: string;
  unit: string;
  note?: string;
  line?: MetricTrend['line'];
  hidden: boolean;
  wide?: boolean;
}) {
  return (
    <div className="hlt-tile" data-wide={wide ? 'true' : undefined}>
      <span className="eyebrow">{label}</span>
      <span className="numeral is-sm">
        <span className="numeral-value">{hidden ? MASK : text}</span>
        {!hidden && unit ? <span className="numeral-unit">{unit}</span> : null}
      </span>
      {!hidden && line && line.v.length > 1 && (
        <Sparkline line={line} width={96} height={22} className="hlt-spark" />
      )}
      {note && !hidden && <span className="hlt-note">{note}</span>}
    </div>
  );
}

/** Drift in plain words (never a judgement): "steady", "up 3 over 30 days". */
const driftNote = (t: MetricTrend | undefined, unit: string): string | undefined => {
  const d = t?.drift;
  if (!d || d.direction === null || d.delta === null) return undefined;
  return d.direction === 'steady'
    ? 'steady over 30 days'
    : `${d.direction} ${formatNumber(Math.abs(d.delta), 1)} ${unit} over 30 days`;
};

/** The readings that have no ring: heart, vitals, body and the rest. Only the ones with a reading or a silent sensor are listed. */
export default function HealthTiles({
  summary,
  trends,
  hidden,
  imperial,
}: {
  summary: HealthSummary;
  trends: Partial<Record<MetricId, MetricTrend>>;
  hidden: boolean;
  imperial: boolean;
}) {
  const tiles = TILES.filter((id) => summary.readings[id]?.available && !RING_IDS.includes(id));
  if (!tiles.length) return null;
  const zones = trends.heart_rate?.zones;
  return (
    <>
      <div className="hlt-tiles" role="group" aria-label="Readings">
        {tiles.map((id) => {
          const r = summary.readings[id];
          const def = METRIC_BY_ID[id];
          const f = formatReading(r, imperial);
          const t = trends[id];
          let note: string | undefined =
            r?.stale && r.ageMs !== null ? `older than usual, ${formatAge(r.ageMs)}` : undefined;
          let { text } = f;
          let label = def.label;
          if (id === 'blood_pressure_systolic') {
            const dia = formatReading(summary.readings.blood_pressure_diastolic, imperial);
            text = `${f.text}/${dia.text}`;
            label = 'Blood pressure';
          }
          if (id === 'heart_rate' && t?.range24h)
            note = `${formatNumber(t.range24h[0])} to ${formatNumber(t.range24h[1])} over 24 h${note ? `; ${note}` : ''}`;
          else note ??= driftNote(t, f.unit);
          return (
            <Tile
              key={id}
              label={label}
              text={text}
              unit={f.unit}
              note={note}
              line={t?.line}
              hidden={hidden}
            />
          );
        })}
      </div>
      {zones && zones.total > 0 && !hidden && (
        <div className="hlt-block">
          <span className="eyebrow">Heart rate bands, last 24 h</span>
          <div
            className="hlt-stagebar"
            role="img"
            aria-label={`Time per heart rate band: ${HR_ZONE_LABELS.map((l, i) => `${l} ${formatMinutes(zones.ms[i] / 60_000)}`).join(', ')}`}
          >
            {zones.ms.map((ms, i) => (
              <i key={HR_ZONE_LABELS[i]} data-band={i} style={{ flexGrow: ms }} />
            ))}
          </div>
          <ul className="hlt-legend">
            {zones.ms.map((ms, i) =>
              ms > 0 ? (
                <li key={HR_ZONE_LABELS[i]} data-band={i}>
                  <i aria-hidden />
                  {HR_ZONE_LABELS[i]} {formatMinutes(ms / 60_000)}
                </li>
              ) : null,
            )}
          </ul>
        </div>
      )}
    </>
  );
}
