import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import type { ElementSpec, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const choices = (values: string[]) => values.map((v) => ({ value: v, label: v }));
const flag = (key: string, label: string, def: boolean, help?: string): FieldSpec => ({
  key,
  kind: 'boolean',
  label,
  default: def,
  ...(help ? { help } : {}),
});
const MORE_INFO = { action: 'more-info' } as const;

const ELEMENTS: readonly ElementSpec[] = [
  { id: 'location', label: 'Location name', groups: ['text', 'visibility'] },
  {
    id: 'orb',
    label: 'Weather orb (glow, blur, shadow, opacity)',
    groups: ['box', 'anim', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
  { id: 'temp', label: 'Temperature', groups: ['text', 'anim', 'visibility'] },
  { id: 'condition', label: 'Condition text', groups: ['text', 'visibility'] },
  { id: 'feels', label: 'Feels like', groups: ['text', 'visibility'] },
  {
    id: 'chips',
    label: 'Humidity, wind, pressure and UV chips',
    groups: ['text', 'box', 'visibility'],
  },
  {
    id: 'uv',
    label: 'UV chip (colour overrides the UV scale colour)',
    groups: ['text', 'box', 'visibility'],
  },
  {
    id: 'compass',
    label: 'Wind compass (colour = arrow)',
    groups: ['line', 'box', 'anim', 'visibility'],
  },
  { id: 'curve_high', label: 'Forecast high line', groups: ['line', 'anim', 'visibility'] },
  { id: 'curve_low', label: 'Forecast low line', groups: ['line', 'visibility'] },
  { id: 'curve_band', label: 'Band between high and low', groups: ['area', 'visibility'] },
  { id: 'day_label', label: 'Day names', groups: ['text', 'visibility'] },
  { id: 'day_icon', label: 'Day icons', groups: ['icon', 'visibility'] },
  { id: 'day_temp', label: 'Day temperatures', groups: ['text', 'visibility'] },
  { id: 'precip', label: 'Precipitation bars and text', groups: ['area', 'text', 'visibility'] },
  { id: 'hour_label', label: 'Hour labels', groups: ['text', 'visibility'] },
  { id: 'hour_icon', label: 'Hour icons', groups: ['icon', 'visibility'] },
  { id: 'hour_temp', label: 'Hour temperatures', groups: ['text', 'visibility'] },
];

/** doshy-weather: the weather orb, readings, a smooth forecast curve and an hourly strip. */
export const WEATHER_SPEC = makeSpec({
  type: 'doshy-weather',
  name: 'Doshy Weather',
  description:
    'A weather card: a condition driven orb, temperature, humidity, wind with a compass, pressure and UV, a smooth 7 day forecast curve and a 24 hour strip.',
  icon: 'mdi:weather-partly-cloudy',
  fields: [
    {
      key: 'entity',
      kind: 'entity',
      label: 'Weather entity',
      domains: ['weather'],
      required: true,
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: choices(['orb', 'compact', 'forecast', 'full']),
      default: 'full',
      help: 'orb: the big orb and readings. compact: one row. forecast: a short header and the forecast. full: everything.',
    },
    {
      key: 'forecast_type',
      kind: 'select',
      label: 'Forecast curve',
      choices: choices(['daily', 'twice_daily']),
      default: 'daily',
      help: 'twice_daily plots the day and the night of every day as one line.',
    },
    {
      key: 'days',
      kind: 'slider',
      label: 'Days in the curve',
      min: 3,
      max: 10,
      step: 1,
      default: 7,
    },
    {
      key: 'hours',
      kind: 'slider',
      label: 'Hours in the strip',
      min: 6,
      max: 48,
      step: 1,
      default: 24,
    },
    flag('show_forecast', 'Show the forecast curve', true),
    flag('show_hourly', 'Show the hourly strip', true),
    flag('show_location', 'Show the name', true),
    flag('show_feels_like', 'Show feels like', true),
    flag('show_humidity', 'Humidity chip', true),
    flag('show_wind', 'Wind chip', true),
    flag('show_pressure', 'Pressure chip', true),
    flag('show_uv', 'UV chip (when the entity reports it)', true),
    flag('show_compass', 'Wind compass (full layout)', true),
    flag('show_precipitation', 'Precipitation bars in the curve', true),
    {
      key: 'sun_entity',
      kind: 'entity',
      label: 'Sun entity (night or day)',
      domains: ['sun'],
      default: 'sun.sun',
      help: 'Decides whether a clear or partly cloudy sky is shown as day or night. Without it the clock decides.',
    },
  ],
  elements: ELEMENTS,
  stub: { entity: { domains: ['weather'] } },
  grid: { columns: 12, rows: 6, minColumns: 4, minRows: 2 },
});
