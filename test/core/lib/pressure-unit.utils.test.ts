import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  PRESSURE_UNITS,
  displayUnit,
  formatChange,
  formatPressure,
  fromHpa,
  toHpa,
} from '@/core/lib/pressure-unit.utils';

const near = (a: number, b: number, eps = 0.01) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);

// ---- units -----------------------------------------------------------------------------------------------------------------------------------

test('known pressures convert to hectopascals', () => {
  near(toHpa(29.92, 'inHg') ?? NaN, 1013.2, 0.1);
  near(toHpa(760, 'mmHg') ?? NaN, 1013.25, 0.01);
  near(toHpa(101.325, 'kPa') ?? NaN, 1013.25, 0.001);
  near(toHpa(101325, 'Pa') ?? NaN, 1013.25, 0.001);
  near(toHpa(14.696, 'psi') ?? NaN, 1013.25, 0.01);
  assert.equal(toHpa(1.01325, 'bar'), 1013.25);
  assert.equal(toHpa(1013, 'mbar'), 1013);
});

test('units are matched without regard to case and unknown ones give nothing', () => {
  assert.equal(toHpa(1000, 'HPA'), 1000);
  assert.equal(toHpa(1000, '°C'), undefined);
  assert.equal(toHpa(1000, undefined), undefined);
  assert.equal(toHpa(Number.NaN, 'hPa'), undefined);
  assert.equal(toHpa(1000, 'constructor'), undefined); // a table lookup by a Home Assistant string never reaches the prototype
});

test('converting to a display unit and back loses nothing', () => {
  for (const unit of PRESSURE_UNITS)
    for (const hpa of [870, 1013.25, 1085]) near(toHpa(fromHpa(hpa, unit), unit) ?? NaN, hpa, 1e-9);
});

test("formatting follows the chosen unit, and Auto the entity's own", () => {
  assert.equal(formatPressure(1013.25, 'hPa'), '1013 hPa');
  assert.equal(formatPressure(1013.25, 'kPa'), '101.3 kPa');
  assert.equal(formatPressure(1013.25, 'inHg'), '29.92 inHg');
  assert.equal(formatPressure(1013.25, 'mmHg'), '760 mmHg');
  assert.equal(formatPressure(1013.25, 'auto', 'inHg'), '29.92 inHg');
  assert.equal(formatPressure(1013.25, 'auto', 'mbar'), '1013 hPa');
  assert.equal(formatPressure(1013.25, 'auto', undefined), '1013 hPa');
  assert.equal(formatPressure(1013.25, 'kPa', 'inHg'), '101.3 kPa');
  assert.equal(displayUnit('auto', 'psi'), 'hPa');
});

test("a change keeps its sign and the unit's precision", () => {
  assert.equal(formatChange(1.24, 'hPa'), '+1.2 hPa');
  assert.equal(formatChange(-3, 'hPa'), '-3.0 hPa');
  assert.equal(formatChange(0, 'hPa'), '0.0 hPa');
  assert.equal(formatChange(-3.386, 'inHg'), '-0.10 inHg');
});
