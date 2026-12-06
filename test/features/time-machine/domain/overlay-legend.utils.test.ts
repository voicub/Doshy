import { describe, expect, it } from 'vitest';
import {
  legendChip,
  legendTitle,
  rampEnds,
  rampGradient,
} from '@/features/time-machine/domain/overlay-legend.utils';

const RAMP = [
  { value: -90, color: '#111', label: 'weak' },
  { value: -65, color: '#222' },
  { value: -45, color: '#333' },
];

describe('overlay legend', () => {
  it('draws a gradient through the stops, evenly spaced, and none without stops', () => {
    expect(rampGradient(RAMP)).toBe('linear-gradient(90deg, #111 0%, #222 50%, #333 100%)');
    expect(rampGradient([{ value: 1, color: '#fff' }])).toBe('linear-gradient(90deg, #fff 0%)');
    expect(rampGradient([])).toBeUndefined();
    expect(rampGradient(undefined)).toBeUndefined();
  });

  it('reads the two ends of a ramp, a label before the value', () => {
    expect(rampEnds(RAMP)).toEqual({ low: 'weak', high: '-45' });
    expect(rampEnds(undefined)).toBeUndefined();
  });

  it('puts the unit in brackets after the title', () => {
    expect(legendTitle({ title: 'Wi-Fi 5 GHz', unit: 'dBm' })).toBe('Wi-Fi 5 GHz (dBm)');
    expect(legendTitle({ title: 'Circuits' })).toBe('Circuits');
  });

  it('shortens a ramp legend to the title, the bar and its ends', () => {
    expect(legendChip({ title: 'Wi-Fi', unit: 'dBm', ramp: RAMP, items: [] })).toEqual({
      title: 'Wi-Fi (dBm)',
      gradient: 'linear-gradient(90deg, #111 0%, #222 50%, #333 100%)',
      low: 'weak',
      high: '-45',
      swatches: undefined,
    });
  });

  it('shortens a swatch legend to its first three swatches', () => {
    const items = ['a', 'b', 'c', 'd'].map((label) => ({ label, color: '#000' }));
    const chip = legendChip({ title: 'Network', items });
    expect(chip.swatches?.map((s) => s.label)).toEqual(['a', 'b', 'c']);
    expect(chip.gradient).toBeUndefined();
  });
});
