import { isRecord } from '@/core/utils/guards.utils';
import {
  METRIC_BY_ID,
  METRIC_IDS,
  type HealthGoals,
  type HealthOverrides,
  type HealthRegistry,
  type HealthStates,
  type MetricId,
  type PersonRef,
  type UnitSystem,
} from '@/features/lovelace/domain/health.adapter';
import { ENTITY_ID_RE } from '@/features/lovelace/domain/lovelace-schema.utils';
import type { Hass, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// What the doshy-health card makes of its config and of the registries Home Assistant hands every card: the people, the manual sensor choices, the goals, the unit system and the
// registry the health search wants. Pure; a wrong value is dropped, never thrown.

export const VARIANTS = ['rings', 'summary', 'sleep', 'trend', 'compact'] as const;
export type Variant = (typeof VARIANTS)[number];

/** The most people one card draws: a card is not a family dashboard. */
export const MAX_PEOPLE = 8;

const isMetric = (v: unknown): v is MetricId =>
  typeof v === 'string' && (METRIC_IDS as readonly string[]).includes(v);

const entityIdOf = (x: unknown): string | null => {
  const id = typeof x === 'string' ? x : isRecord(x) ? x.entity : undefined;
  return typeof id === 'string' && ENTITY_ID_RE.test(id) ? id : null;
};

/** The people of a card: `entity` first, then `entities` (ids or `{ entity }` rows), no repeats, at most MAX_PEOPLE. */
export function peopleOf(cfg: Record<string, unknown>): string[] {
  const list = Array.isArray(cfg.entities) ? cfg.entities : [];
  const ids = [cfg.entity, ...list].map(entityIdOf).filter((x): x is string => x !== null);
  return [...new Set(ids)].slice(0, MAX_PEOPLE);
}

/** `person.anna` named from its state: the friendly name, else the object id in words. */
export function personRefsOf(states: HassStates, ids: readonly string[]): PersonRef[] {
  return ids.map((entity) => {
    const fn = states[entity]?.attributes.friendly_name;
    const raw =
      typeof fn === 'string' && fn.trim() ? fn.trim() : entity.slice(entity.indexOf('.') + 1);
    const name = raw.replace(/_/g, ' ');
    return { entity, name: name.charAt(0).toUpperCase() + name.slice(1) };
  });
}

/**
 * The manual sensor choices of the card as the health search reads them. A row without `person` belongs to the first person of the card; `ignore: true` is "use nothing".
 * A row with a bad metric or entity id is dropped.
 */
export function overridesOf(
  cfg: Record<string, unknown>,
  people: readonly string[],
): HealthOverrides {
  const rows = Array.isArray(cfg.overrides) ? cfg.overrides : [];
  const out: HealthOverrides = {};
  for (const row of rows) {
    if (!isRecord(row) || !isMetric(row.metric)) continue;
    const person = entityIdOf(row.person) ?? people[0];
    if (!person) continue;
    const entity = row.ignore === true ? null : entityIdOf(row.entity);
    if (entity === null && row.ignore !== true) continue;
    out[person] = { ...out[person], [row.metric]: entity };
  }
  return out;
}

/** The goals of the card: a metric with a finite goal of at least 1 (the table decides which metrics have a ring). */
export function goalsOf(cfg: Record<string, unknown>): HealthGoals {
  const rows = Array.isArray(cfg.goals) ? cfg.goals : [];
  const out: HealthGoals = {};
  for (const row of rows) {
    if (!isRecord(row) || !isMetric(row.metric)) continue;
    const v = typeof row.value === 'number' ? row.value : Number(row.value);
    if (Number.isFinite(v) && v >= 1 && METRIC_BY_ID[row.metric]) out[row.metric] = v;
  }
  return out;
}

/** `auto` follows Home Assistant's length unit (miles mean imperial); `metric` and `imperial` are the card's own choice. */
export function unitSystemOf(setting: unknown, length: string | undefined): UnitSystem {
  if (setting === 'metric' || setting === 'imperial') return setting;
  return length === 'mi' || length === 'ft' ? 'imperial' : 'metric';
}

type WithDevices = Hass & {
  devices?: Record<string, { id?: string; name?: string; name_by_user?: string | null }>;
};

/** The device and entity registries the frontend gives a card, in the shape the health search takes; undefined when Home Assistant gave none (the phone's name is then used). */
export function registryOf(h: WithDevices): HealthRegistry | undefined {
  if (!h.entities || !h.devices) return undefined;
  return {
    devices: Object.entries(h.devices).map(([id, d]) => ({
      id: d.id ?? id,
      name: d.name_by_user || d.name || id,
    })),
    entities: Object.values(h.entities).map((e) => ({
      id: e.entity_id,
      deviceId: e.device_id ?? null,
    })),
  };
}

/** The states of Home Assistant as the health search reads them (same shape, wider attribute type). */
export const healthStates = (states: HassStates): HealthStates => states as unknown as HealthStates;
