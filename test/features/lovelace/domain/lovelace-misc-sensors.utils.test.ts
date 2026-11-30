import { expect, test } from 'vitest';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  sparkPaths,
  thresholdLevel,
  trendOf,
  valueParts,
} from '@/features/lovelace/domain/lovelace-misc-sensors.utils';

const st = (state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: 'sensor.x',
  state,
  attributes,
});
const pts = (...v: number[]) => v.map((x, i) => ({ t: i * 1000, v: x }));

test('threshold levels: alert beats warn, nothing is ok', () => {
  const row = { warn_above: 25, alert_above: 30, warn_below: 10, alert_below: 5 };
  expect(thresholdLevel(20, row)).toBe('ok');
  expect(thresholdLevel(26, row)).toBe('warn');
  expect(thresholdLevel(31, row)).toBe('alert');
  expect(thresholdLevel(8, row)).toBe('warn');
  expect(thresholdLevel(4, row)).toBe('alert');
  expect(thresholdLevel(25, row)).toBe('ok');
  expect(thresholdLevel(null, row)).toBe('ok');
  expect(thresholdLevel(Number.NaN, row)).toBe('ok');
  expect(thresholdLevel(100, {})).toBe('ok');
  expect(thresholdLevel(0, { warn_below: 0.5 })).toBe('warn');
});

test('value parts: numbers with decimals, units overridden, power scaled', () => {
  expect(valueParts(st('20.456', { unit_of_measurement: '°C' }), {})).toEqual({
    value: '20.5',
    unit: '°C',
    numeric: 20.456,
  });
  expect(valueParts(st('20.456', { unit_of_measurement: '°C' }), { decimals: 0 })).toMatchObject({
    value: '20',
  });
  expect(valueParts(st('20.4'), { unit: 'deg' })).toMatchObject({ unit: 'deg' });
  expect(valueParts(st('1480', { unit_of_measurement: 'W' }), {})).toMatchObject({
    value: '1.48',
    unit: 'kW',
  });
  expect(valueParts(st('850', { unit_of_measurement: 'W' }), {})).toMatchObject({
    value: '850',
    unit: 'W',
  });
  expect(valueParts(st('1480', { unit_of_measurement: 'W' }), { decimals: 0 })).toMatchObject({
    value: '1,480',
    unit: 'W',
  });
  expect(valueParts(st('12.5', { unit_of_measurement: 'kWh' }), {})).toMatchObject({
    value: '12.5',
    unit: 'kWh',
  });
});

test('value parts for words and missing entities', () => {
  expect(valueParts(st('home'), {})).toEqual({ value: 'Home', unit: '', numeric: null });
  expect(valueParts(st('unavailable'), {})).toMatchObject({ value: 'Unavailable', numeric: null });
  expect(valueParts(undefined, {})).toEqual({ value: '', unit: '', numeric: null });
});

test('trend is flat for small moves, up or down for big ones', () => {
  expect(trendOf(pts(1, 2, 3, 10)).dir).toBe('up');
  expect(trendOf(pts(10, 5, 3, 1)).dir).toBe('down');
  expect(trendOf(pts(5, 5, 5)).dir).toBe('flat');
  expect(trendOf(pts(0, 100, 0, 3)).dir).toBe('flat');
  expect(trendOf(pts(4)).dir).toBe('flat');
  expect(trendOf([]).dir).toBe('flat');
  expect(trendOf(pts(1, 11)).delta).toBe(10);
});

test('sparklines need two points and room', () => {
  expect(sparkPaths([], 100, 30)).toEqual({ line: '', area: '', last: null });
  expect(sparkPaths(pts(1), 100, 30).line).toBe('');
  expect(sparkPaths(pts(1, 2), 3, 30).line).toBe('');
  const s = sparkPaths(pts(1, 5, 2, 8), 100, 30, 2);
  expect(s.line.startsWith('M')).toBe(true);
  expect(s.area.endsWith('Z')).toBe(true);
  expect(s.last).toEqual({ x: 98, y: 2 });
  const flat = sparkPaths(pts(3, 3, 3), 100, 30, 2);
  expect(flat.line).not.toContain('NaN');
});
