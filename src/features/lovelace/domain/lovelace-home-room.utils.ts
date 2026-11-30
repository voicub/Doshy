import { lightColor } from '@/features/lovelace/domain/look.adapter';
import { unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { celsiusOf } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  firstReading,
  roomMood,
  type AreaGroups,
  type RoomMood,
} from '@/features/lovelace/domain/lovelace-home-area.utils';
import { pctOf } from '@/features/lovelace/domain/lovelace-home-light.utils';
import { parseRows, type RowConfig } from '@/features/lovelace/domain/lovelace-home-rows.utils';

// What the Room card shows and where it comes from: what the config names wins, what the area holds fills the rest. Pure.

export type RoomSetup = {
  lights?: unknown;
  scenes?: unknown;
  entities?: unknown;
  temperature?: unknown;
  humidity?: unknown;
  presence?: unknown;
};

export type RoomPlan = {
  lights: RowConfig[];
  scenes: RowConfig[];
  /** the small tiles: only what the config lists */ entities: RowConfig[];
  temperature: string[];
  humidity: string[];
  presence: string[];
  /** thermostats of the area: a temperature or humidity of their own stands in when there is no sensor */ climates: string[];
};

const ids = (v: unknown): string[] =>
  parseRows(typeof v === 'string' ? [v] : v).map((r) => r.entity);

/** The lights, scenes, readings and presence sensors of a room: named in the config, else those of the area. */
export function planRoom(cfg: RoomSetup, area: AreaGroups): RoomPlan {
  const pick = (named: unknown, fromArea: string[]): string[] => {
    const own = ids(named);
    return own.length ? own : fromArea;
  };
  const rows = (named: unknown, fromArea: string[]): RowConfig[] => {
    const own = parseRows(named);
    return own.length ? own : parseRows(fromArea);
  };
  return {
    lights: rows(cfg.lights, area.lights),
    scenes: rows(cfg.scenes, area.scenes),
    entities: parseRows(cfg.entities),
    temperature: pick(cfg.temperature, area.temperature),
    humidity: pick(cfg.humidity, area.humidity),
    presence: pick(cfg.presence, area.presence),
    climates: area.climates,
  };
}

export type Reading = { id: string; value: number; unit: string };

/** The first working sensor, else the first thermostat that reports it as `current_temperature` or `current_humidity`. */
export function roomReading(
  sensors: readonly string[],
  climates: readonly string[],
  states: HassStates,
  kind: 'temperature' | 'humidity',
): Reading | null {
  const own = firstReading(sensors, states);
  if (own) return { ...own, unit: unitOf(states[own.id]) || (kind === 'temperature' ? '°C' : '%') };
  const stand = firstReading(
    climates,
    states,
    kind === 'temperature' ? 'current_temperature' : 'current_humidity',
  );
  if (!stand) return null;
  return {
    ...stand,
    unit:
      kind === 'temperature'
        ? ((states[stand.id]?.attributes.temperature_unit as string | undefined) ?? '°C')
        : '%',
  };
}

/** The tint of the room: from its lit lights (their real colours and brightness), else from the temperature. */
export function moodOf(
  lights: readonly string[],
  states: HassStates,
  temperature: Reading | null,
): RoomMood {
  const lit = lights
    .map((id) => states[id])
    .filter((st) => st?.state === 'on')
    .map((st) => ({ rgb: lightColor(st), level: (pctOf(st) ?? 100) / 100 }));
  return roomMood(lit, temperature ? celsiusOf(temperature.value, temperature.unit) : null);
}
