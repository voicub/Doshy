import { describe, expect, it } from 'vitest';
import { energyDayOf, hoursSinceMidnight } from '@/features/energy/domain/energy-day.utils';
import { HOUR } from '@/features/live/domain/stats.utils';

const MIDNIGHT = Date.UTC(2026, 10, 28);
const counter = (values: number[]) => ({
  kind: 'num' as const,
  t: values.map((_, i) => MIDNIGHT + i * HOUR),
  v: values,
});

describe('hoursSinceMidnight', () => {
  it('asks for one more hour than has passed, so the value at midnight is covered', () => {
    expect(hoursSinceMidnight(MIDNIGHT + 5.5 * HOUR, MIDNIGHT)).toBe(7);
  });

  it('asks for at least one hour just after midnight and at most a week', () => {
    expect(hoursSinceMidnight(MIDNIGHT, MIDNIGHT)).toBe(1);
    expect(hoursSinceMidnight(MIDNIGHT + 400 * HOUR, MIDNIGHT)).toBe(168);
  });
});

describe('energyDayOf', () => {
  const sources = {
    solarKwh: 'sensor.pv',
    importKwh: 'sensor.in',
    exportKwh: 'sensor.out',
    fixedPrice: 0.5,
  };

  it('adds up the rises of each counter and prices what was bought at the fixed price', () => {
    const series = {
      'sensor.pv': counter([10, 12, 15]),
      'sensor.in': counter([100, 101, 103]),
      'sensor.out': counter([5, 5, 6]),
    };
    const states = { 'sensor.pv': { state: '15', attributes: { unit_of_measurement: 'kWh' } } };
    const day = energyDayOf(sources, series, states, MIDNIGHT);
    expect(day.solarKwh).toBe(5);
    expect(day.importKwh).toBe(3);
    expect(day.exportKwh).toBe(1);
    expect(day.cost).toBe(1.5);
  });

  it('reads a Wh counter as kWh', () => {
    const states = { 'sensor.in': { state: '4000', attributes: { unit_of_measurement: 'Wh' } } };
    const day = energyDayOf(
      { importKwh: 'sensor.in' },
      { 'sensor.in': counter([1000, 3000]) },
      states,
      MIDNIGHT,
    );
    expect(day.importKwh).toBeCloseTo(3);
  });

  it('leaves out a counter with no numeric history and has no cost without a fixed price or an import', () => {
    const series = { 'sensor.in': counter([1, 2]) };
    expect(energyDayOf({ importKwh: 'sensor.in' }, series, {}, MIDNIGHT).cost).toBeUndefined();
    expect(energyDayOf({ solarKwh: 'sensor.pv', fixedPrice: 1 }, {}, {}, MIDNIGHT)).toEqual({
      solarKwh: undefined,
      importKwh: undefined,
      exportKwh: undefined,
      cost: undefined,
    });
    const stateSeries = { 'sensor.in': { kind: 'state' as const, changes: [] } };
    expect(
      energyDayOf({ importKwh: 'sensor.in', fixedPrice: 1 }, stateSeries, {}, MIDNIGHT).importKwh,
    ).toBeUndefined();
  });

  it('counts the climb to the live reading, the step across a midnight reset only once', () => {
    const series = { 'sensor.pv': counter([8, 9, 0.5]) };
    const states = { 'sensor.pv': { state: '2', attributes: { unit_of_measurement: 'kWh' } } };
    expect(energyDayOf({ solarKwh: 'sensor.pv' }, series, states, MIDNIGHT).solarKwh).toBeCloseTo(
      1 + 1.5,
    );
  });
});
