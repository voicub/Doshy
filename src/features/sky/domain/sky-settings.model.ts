import { isRecord } from '@/core/utils/guards.utils';
import {
  HOLIDAY_IDS,
  SEASONS,
  type EasterRite,
  type HolidayId,
  type Season,
} from '@/features/vegetation/domain/season.utils';
import { parsePins, type SkyPins } from './live-sky.utils';
import { WEATHER_KINDS, type WeatherKind } from './sky.utils';

/** What the owner chose about the sky, as it is stored (the store adds the setters). */
export type SkySettingsData = {
  timeMode: 'auto' | 'manual'; // manual uses the store's `time` preset (day/dusk/night)
  weatherMode: 'auto' | WeatherKind;
  /** which `weather.*` entity auto follows: "auto" picks the home's own, else the first */
  weatherEntity: string;
  seasonMode: 'auto' | Season;
  holidayMode: 'auto' | 'none' | HolidayId;
  easterRite: EasterRite;
  /** auto follows Home Assistant (weather entity or station sensors); manual uses windSpeed / windFrom */
  windMode: 'auto' | 'manual';
  windSpeed: number; // m/s
  windFrom: number; // degrees the wind blows FROM, clockwise from north
  /** the owner's manual choices from before "Real sky and weather" was switched on, to bring back when it is switched off */
  lastPins: SkyPins | null;
};

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.find((x) => x === v) ?? fallback;

/** Stored settings of any version: every field that is still valid is kept, the rest gets its default. */
export function migrateSky(old: unknown): SkySettingsData {
  const o = isRecord(old) ? old : {};
  return {
    timeMode: oneOf(o.timeMode, ['auto', 'manual'], 'auto'),
    weatherMode: oneOf(o.weatherMode, ['auto', ...WEATHER_KINDS], 'auto'),
    weatherEntity:
      typeof o.weatherEntity === 'string' && o.weatherEntity.startsWith('weather.')
        ? o.weatherEntity
        : 'auto',
    seasonMode: oneOf(o.seasonMode, ['auto', ...SEASONS], 'auto'),
    holidayMode: oneOf(o.holidayMode, ['auto', 'none', ...HOLIDAY_IDS], 'auto'),
    easterRite: oneOf(o.easterRite, ['orthodox', 'western'], 'orthodox'),
    windMode: oneOf(o.windMode, ['auto', 'manual'], 'auto'),
    windSpeed: typeof o.windSpeed === 'number' && Number.isFinite(o.windSpeed) ? o.windSpeed : 4,
    windFrom: typeof o.windFrom === 'number' && Number.isFinite(o.windFrom) ? o.windFrom : 270,
    lastPins: parsePins(o.lastPins),
  };
}
