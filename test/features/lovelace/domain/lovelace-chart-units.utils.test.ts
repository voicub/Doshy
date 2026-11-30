import { expect, test } from 'vitest';
import {
  assignAxes,
  convertPoints,
  convertUnit,
} from '@/features/lovelace/domain/lovelace-chart-units.utils';

test('convertUnit converts power, energy and temperature', () => {
  expect(convertUnit(1500, 'W', 'kW')).toBeCloseTo(1.5);
  expect(convertUnit(2, 'kW', 'W')).toBeCloseTo(2000);
  expect(convertUnit(2.5, 'kWh', 'Wh')).toBeCloseTo(2500);
  expect(convertUnit(1200, 'Wh', 'kWh')).toBeCloseTo(1.2);
  expect(convertUnit(1, 'MW', 'kW')).toBeCloseTo(1000);
  expect(convertUnit(0, '°C', '°F')).toBeCloseTo(32);
  expect(convertUnit(212, '°F', '°C')).toBeCloseTo(100);
  expect(convertUnit(20, 'C', 'F')).toBeCloseTo(68);
});

test('convertUnit passes equal units, and refuses what cannot be converted', () => {
  expect(convertUnit(5, 'W', 'W')).toBe(5);
  expect(convertUnit(5, '%', '')).toBe(5);
  expect(convertUnit(5, 'W', 'kWh')).toBeNull();
  expect(convertUnit(5, '%', 'W')).toBeNull();
  expect(convertUnit(5, '', 'W')).toBeNull();
  expect(convertUnit(5, '°C', 'W')).toBeNull();
});

test('convertPoints converts every point, or says it could not', () => {
  const pts = [
    { t: 1, v: 1000 },
    { t: 2, v: 2500 },
  ];
  expect(convertPoints(pts, 'W', 'kW')).toEqual({
    points: [
      { t: 1, v: 1 },
      { t: 2, v: 2.5 },
    ],
    ok: true,
    unit: 'kW',
  });
  expect(convertPoints(pts, 'W', undefined)).toEqual({ points: pts, ok: true, unit: 'W' });
  expect(convertPoints(pts, 'W', 'W').unit).toBe('W');
  const bad = convertPoints(pts, 'W', '°C');
  expect(bad.ok).toBe(false);
  expect(bad.unit).toBe('W');
  expect(bad.points).toEqual(pts);
  expect(convertPoints([], 'W', 'kW').points).toEqual([]);
});

test('assignAxes: one unit shares the left axis, a second unit gets the right', () => {
  const a = assignAxes([
    { key: '0', axis: 'auto', unit: '°C' },
    { key: '1', axis: 'auto', unit: '%' },
    { key: '2', axis: 'auto', unit: '°C' },
  ]);
  expect(a.axis).toEqual({ '0': 'left', '1': 'right', '2': 'left' });
  expect(a.units).toEqual({ left: '°C', right: '%' });
  expect(a.skipped).toEqual([]);
  expect(a.mixed).toEqual([]);
});

test('assignAxes: a third unit has no axis and is reported', () => {
  const a = assignAxes([
    { key: '0', axis: 'auto', unit: '°C' },
    { key: '1', axis: 'auto', unit: '%' },
    { key: '2', axis: 'auto', unit: 'W' },
    { key: '3', axis: 'auto', unit: '%' },
  ]);
  expect(a.axis['2']).toBeNull();
  expect(a.axis['3']).toBe('right');
  expect(a.skipped).toEqual(['2']);
});

test('assignAxes: explicit axes are kept, auto series join them by unit', () => {
  const a = assignAxes([
    { key: '0', axis: 'auto', unit: '%' },
    { key: '1', axis: 'right', unit: 'W' },
    { key: '2', axis: 'auto', unit: 'W' },
  ]);
  expect(a.axis).toEqual({ '0': 'left', '1': 'right', '2': 'right' });
});

test('assignAxes: an explicit axis with two units is flagged as mixed', () => {
  const a = assignAxes([
    { key: '0', axis: 'left', unit: 'W' },
    { key: '1', axis: 'left', unit: 'kW' },
    { key: '2', axis: 'right', unit: '%' },
  ]);
  expect(a.mixed).toEqual(['left']);
  expect(a.skipped).toEqual([]);
});

test('assignAxes: unitless series are a unit of their own, nothing gives nothing', () => {
  const a = assignAxes([
    { key: '0', axis: 'auto', unit: '' },
    { key: '1', axis: 'auto', unit: 'W' },
  ]);
  expect(a.axis).toEqual({ '0': 'left', '1': 'right' });
  expect(assignAxes([])).toEqual({ axis: {}, units: {}, skipped: [], mixed: [] });
});
