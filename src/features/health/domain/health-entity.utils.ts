// One entity against the metric table: which metric does its name say, how well does its unit fit, and is it saying anything at all. Pure; the person is decided elsewhere.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { METRICS } from './health-metrics.constants';
import { normUnit, unitFits } from './health-units.utils';
import type { MetricDef, MetricId } from './health.model';

const UNUSABLE: Record<string, true> = {
  '': true,
  unknown: true,
  unavailable: true,
  none: true,
  null: true,
};

/** A state that carries a reading: not unavailable, unknown or empty. */
export const isUsable = (st: HAState | undefined): boolean =>
  !!st && !UNUSABLE[st.state.trim().toLowerCase()];

/** Name text for comparing: lower case, accents and punctuation gone, words separated by one space. */
export const normName = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** What the object id of an entity says: the metric, how well (position in the metric's name list), the part in front of it (the person or device name) and Home Assistant's `_2` index. */
export type Parsed = {
  metric: MetricId;
  nameIdx: number;
  prefix: string;
  /** The `_2` that Home Assistant adds when a name is taken; 1 when there is none. */
  index: number;
};

const INDEX = /_(\d{1,2})$/;
const cache = new Map<string, Parsed | null>();
const MAX_CACHE = 20_000;
const weakCache = new Map<string, MetricDef | null>();

function parseBase(base: string): Omit<Parsed, 'index'> | null {
  let best: Omit<Parsed, 'index'> | null = null;
  let bestLen = 0;
  for (const m of METRICS)
    for (let nameIdx = 0; nameIdx < m.names.length; nameIdx++) {
      const n = m.names[nameIdx];
      if (base !== n && !base.endsWith(`_${n}`)) continue;
      if (n.length < bestLen || (n.length === bestLen && best)) continue;
      best = {
        metric: m.id,
        nameIdx,
        prefix: base === n ? '' : base.slice(0, base.length - n.length - 1),
      };
      bestLen = n.length;
    }
  return best;
}

/** The metric an object id (the part after `sensor.`) names, or null. A trailing `_2` is the index, not part of the name. The answer is cached per id. */
export function parseObjectId(obj: string): Parsed | null {
  const hit = cache.get(obj);
  if (hit !== undefined) return hit;
  const m = INDEX.exec(obj);
  const stripped = m ? parseBase(obj.slice(0, m.index)) : null;
  const parsed = stripped
    ? { ...stripped, index: Number(m?.[1] ?? 1) }
    : ((): Parsed | null => {
        const whole = parseBase(obj);
        return whole ? { ...whole, index: 1 } : null;
      })();
  if (cache.size >= MAX_CACHE) cache.clear();
  cache.set(obj, parsed);
  return parsed;
}

/** Domains that carry health readings: Home Assistant sensors, and the `hae.` states the Health Auto Export app publishes by itself. */
export const isReadingEntity = (entity: string): boolean =>
  entity.startsWith('sensor.') || entity.startsWith('hae.');

/** The part of an entity id after the domain. */
export const objectOf = (entity: string): string => entity.slice(entity.indexOf('.') + 1);

/** `entity_id` without the domain and without a trailing `_2`: the name a tracker or a device goes by. */
export const baseName = (entity: string): string =>
  entity.slice(entity.indexOf('.') + 1).replace(INDEX, '');

/** The `_2` Home Assistant added to an entity id (1 when there is none). */
export const entityIndex = (entity: string): number => Number(INDEX.exec(entity)?.[1] ?? 1);

/** A weaker match: the object id says little but the friendly name, the unit or the device class point at a metric (the longest name phrase wins). Never more than `low`. */
export function weakMetric(st: HAState): MetricDef | null {
  const key = `${st.entity_id}|${st.attributes.friendly_name ?? ''}|${st.attributes.unit_of_measurement ?? ''}|${st.attributes.device_class ?? ''}`;
  const hit = weakCache.get(key);
  if (hit !== undefined) return hit;
  const found = weakOf(st);
  if (weakCache.size >= MAX_CACHE) weakCache.clear();
  weakCache.set(key, found);
  return found;
}

function weakOf(st: HAState): MetricDef | null {
  const unit = normUnit(st.attributes.unit_of_measurement);
  const label = st.attributes.friendly_name ?? '';
  let best: MetricDef | null = null;
  let bestLen = 0;
  for (const m of METRICS) {
    const hit = m.group === 'phone' ? null : m.nameRe?.exec(label);
    if (hit && hit[0].length > bestLen && (!unit || unitFits(m.base, unit)))
      [best, bestLen] = [m, hit[0].length];
  }
  if (best) return best;
  const dc = st.attributes.device_class;
  if (!dc || !unit) return null;
  return (
    METRICS.find(
      (m) => m.group !== 'phone' && m.deviceClasses?.includes(dc) && unitFits(m.base, unit),
    ) ?? null
  );
}
