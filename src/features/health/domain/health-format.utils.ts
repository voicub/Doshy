// Words and numbers for health readings: calm, factual, never a judgement. Pure.
import { METRIC_BY_ID } from './health-metrics.constants';
import { display } from './health-units.utils';
import type { MetricId } from './health.model';
import type { MetricReading } from './health-summary.utils';

const grouped = (digits: number): Intl.NumberFormat =>
  new Intl.NumberFormat(undefined, { minimumFractionDigits: 0, maximumFractionDigits: digits });

/** A number with the thousands separator of the reader's locale and at most `digits` decimals (`6214` becomes "6,214"). */
export const formatNumber = (v: number, digits = 0): string => grouped(digits).format(v);

/** A short count: 6200 is "6.2k" (the one-line chip and the compact card). */
export const formatShort = (v: number): string =>
  Math.abs(v) >= 1000 ? `${grouped(1).format(v / 1000)}k` : formatNumber(v);

/** Minutes as "7 h 12 min", "45 min" or "8 h". */
export function formatMinutes(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** A pace in metres per second as minutes per kilometre ("6:12 /km") or per mile when imperial. */
export function formatPace(mps: number, imperial = false): string {
  if (!(mps > 0.2)) return 'standing';
  const secPer = Math.round((imperial ? 1609.344 : 1000) / mps);
  return `${Math.floor(secPer / 60)}:${String(secPer % 60).padStart(2, '0')} /${imperial ? 'mi' : 'km'}`;
}

/** "just now", "4 min ago", "3 h ago", "2 days ago". */
export function formatAge(ms: number | null): string {
  if (ms === null) return 'no report yet';
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} days ago`;
}

/** Local clock time "23:10" from ms. */
export const formatClock = (ms: number): string =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** A number already in the base unit of `metric` (a mean, a goal) as text and unit, the way a reading of that metric is written. */
export function formatBase(
  metric: MetricId,
  value: number,
  imperial = false,
): { text: string; unit: string } {
  const def = METRIC_BY_ID[metric];
  if (def.base === 'min' && def.kind === 'duration')
    return { text: formatMinutes(value), unit: '' };
  if (def.base === 'mps') return { text: formatPace(value, imperial), unit: '' };
  const shown = display(def.base, value, imperial ? 'imperial' : 'metric');
  return { text: formatNumber(shown.value, shown.digits), unit: shown.unit };
}

/** The reading as the text and the unit the owner reads; the dash when there is nothing to say. */
export function formatReading(
  r: MetricReading | undefined,
  imperial = false,
): { text: string; unit: string } {
  if (!r || !r.available) return { text: '-', unit: '' };
  if (METRIC_BY_ID[r.metric].kind === 'timestamp') {
    const ms = Date.parse(r.text ?? '');
    return { text: Number.isFinite(ms) ? formatClock(ms) : '-', unit: '' };
  }
  if (r.value === null || !r.shown)
    return { text: r.text ? r.text.replace(/_/g, ' ') : '-', unit: '' };
  return formatBase(r.metric, r.value, imperial);
}
