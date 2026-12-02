import { describe, expect, it } from 'vitest';
import {
  THERMAL_DEFS,
  aggregateLabel,
  aggregatesFor,
  bandOf,
  formatThermal,
  legendRange,
  unitOf,
} from '@/features/thermal/domain/thermal-metrics.utils';
import { THERMAL_METRICS, DEFAULT_COMFORT } from '@/features/thermal/domain/thermal.model';

describe('bandOf', () => {
  it('gives both ends for temperature and humidity, only a top for CO2, none otherwise', () => {
    expect(bandOf('temperature', DEFAULT_COMFORT)).toEqual({ lo: 19, hi: 24 });
    expect(bandOf('humidity', DEFAULT_COMFORT)).toEqual({ lo: 40, hi: 60 });
    expect(bandOf('co2', DEFAULT_COMFORT)).toEqual({ hi: 1000 });
    for (const m of ['light', 'noise', 'occupancy', 'power'] as const)
      expect(bandOf(m, DEFAULT_COMFORT)).toBeUndefined();
  });
});

describe('aggregatesFor', () => {
  it('offers above and below only for metrics with a band', () => {
    expect(aggregatesFor('temperature')).toEqual(['mean', 'min', 'max', 'above', 'below']);
    expect(aggregatesFor('light')).toEqual(['mean', 'min', 'max']);
    expect(aggregatesFor('power')).toEqual(['mean', 'min', 'max']);
  });

  it('offers occupancy only its mean', () => {
    expect(aggregatesFor('occupancy')).toEqual(['mean']);
  });
});

describe('unitOf', () => {
  it('is a percent for time above and below, else the metric unit', () => {
    expect(unitOf('temperature', 'above')).toBe('%');
    expect(unitOf('co2', 'below')).toBe('%');
    expect(unitOf('temperature', 'mean')).toBe('°C');
    expect(unitOf('power', 'max')).toBe('W');
    expect(unitOf('co2', 'mean')).toBe('ppm');
  });

  it('every metric has a definition with a valid range', () => {
    for (const m of THERMAL_METRICS)
      expect(THERMAL_DEFS[m].valid[0]).toBeLessThan(THERMAL_DEFS[m].valid[1]);
  });
});

describe('legendRange', () => {
  it('is 0..100 for percentages and occupancy', () => {
    expect(legendRange('temperature', 'above', [5, 50])).toEqual([0, 100]);
    expect(legendRange('occupancy', 'mean', [])).toEqual([0, 100]);
  });

  it('starts power at 0 and rounds the top to a nice number, at least 100', () => {
    expect(legendRange('power', 'mean', [])).toEqual([0, 100]);
    expect(legendRange('power', 'max', [30])).toEqual([0, 100]);
    expect(legendRange('power', 'max', [1300])).toEqual([0, 2000]);
    expect(legendRange('power', 'max', [4200])).toEqual([0, 5000]);
  });

  it('follows the heat map ranges for climate metrics', () => {
    expect(legendRange('temperature', 'mean', [])).toEqual([18, 26]);
    const [lo, hi] = legendRange('temperature', 'mean', [20.2, 21.1]);
    expect(lo).toBeLessThanOrEqual(20);
    expect(hi).toBeGreaterThanOrEqual(22);
    expect(hi - lo).toBeGreaterThanOrEqual(4);
  });
});

describe('formatThermal', () => {
  it('formats percentages and occupancy rounded', () => {
    expect(formatThermal('temperature', 'above', 33.4)).toBe('33 %');
    expect(formatThermal('occupancy', 'mean', 99.6)).toBe('100 %');
  });

  it('formats power in W, or in kW from 1000', () => {
    expect(formatThermal('power', 'mean', 480.4)).toBe('480 W');
    expect(formatThermal('power', 'mean', 999)).toBe('999 W');
    expect(formatThermal('power', 'mean', 1250)).toBe('1.3 kW');
  });

  it('formats climate metrics with their unit', () => {
    expect(formatThermal('temperature', 'mean', 21.44)).toBe('21.4 °C');
    expect(formatThermal('humidity', 'mean', 61.2)).toBe('61 %');
    expect(formatThermal('co2', 'max', 812)).toBe('812 ppm');
  });
});

describe('aggregateLabel', () => {
  it('names each aggregate and always says time occupied for occupancy', () => {
    expect(aggregateLabel('mean', 'temperature')).toBe('Average');
    expect(aggregateLabel('min', 'temperature')).toBe('Lowest');
    expect(aggregateLabel('max', 'temperature')).toBe('Highest');
    expect(aggregateLabel('above', 'temperature')).toBe('Time above comfort');
    expect(aggregateLabel('below', 'temperature')).toBe('Time below comfort');
    expect(aggregateLabel('max', 'occupancy')).toBe('Time occupied');
  });
});
