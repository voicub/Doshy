import { describe, expect, it } from 'vitest';
import { whyChart, type WhyChartArgs } from '@/features/thermal/domain/why-chart.utils';
import type { Series } from '@/features/live/domain/stats.utils';

const num = (t: number[], v: number[]): Series => ({ kind: 'num', t, v });
const base = (over: Partial<WhyChartArgs> = {}): WhyChartArgs => ({
  from: 0,
  to: 1000,
  at: 500,
  heating: [],
  windows: [],
  width: 100,
  height: 50,
  hold: 1_000_000,
  ...over,
});
const moves = (d: string) => (d.match(/M/g) ?? []).length;

describe('whyChart lines', () => {
  it('draws only the lines that have data', () => {
    const c = whyChart(base({ temp: num([0], [20]) }));
    expect(c.lines.map((l) => l.id)).toEqual(['temp']);
    expect(whyChart(base()).lines).toEqual([]);
  });

  it('draws temp, outdoor and setpoint in that order, as one path each', () => {
    const c = whyChart(
      base({ temp: num([0], [20]), outdoor: num([0], [5]), setpoint: num([0], [21]) }),
    );
    expect(c.lines.map((l) => l.id)).toEqual(['temp', 'outdoor', 'setpoint']);
    for (const l of c.lines) expect(moves(l.d)).toBe(1);
    expect(c.lines[0].d.startsWith('M0 ')).toBe(true);
  });

  it('breaks a line where the reading is older than the hold', () => {
    const c = whyChart(base({ temp: num([0, 800], [20, 21]), hold: 100 }));
    expect(moves(c.lines[0].d)).toBe(2);
  });

  it('keeps one stroke when readings keep arriving inside the hold', () => {
    const c = whyChart(base({ temp: num([0, 500], [20, 21]), hold: 600 }));
    expect(moves(c.lines[0].d)).toBe(1);
  });

  it('puts higher values higher up (smaller y) inside the chart height', () => {
    const c = whyChart(base({ temp: num([0, 500], [10, 30]) }));
    const ys = [...c.lines[0].d.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(ys[0]).toBeGreaterThan(ys[ys.length - 1]);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(50);
    }
  });
});

describe('whyChart y range', () => {
  it('covers the data rounded outward', () => {
    const c = whyChart(base({ temp: num([0], [14.2]), outdoor: num([0], [-2.5]) }));
    expect(c.low).toBe(-3);
    expect(c.high).toBe(15);
  });

  it('is at least four degrees, widening around the data', () => {
    const flat = whyChart(base({ temp: num([0], [20]) }));
    expect(flat.high - flat.low).toBeGreaterThanOrEqual(4);
    expect(flat.low).toBeLessThan(20);
    expect(flat.high).toBeGreaterThan(20);
    expect(whyChart(base()).high - whyChart(base()).low).toBeGreaterThanOrEqual(4);
  });

  it('leaves a range of exactly four alone', () => {
    const c = whyChart(base({ temp: num([0], [20]), setpoint: num([0], [24]) }));
    expect([c.low, c.high]).toEqual([20, 24]);
  });

  it('has five y ticks from the bottom of the chart to the top', () => {
    const c = whyChart(base({ temp: num([0], [20]), setpoint: num([0], [24]) }));
    expect(c.yTicks).toHaveLength(5);
    expect(c.yTicks[0]).toEqual({ y: 50, label: '20' });
    expect(c.yTicks[4]).toEqual({ y: 0, label: '24' });
  });
});

describe('whyChart bands, cursor and x ticks', () => {
  it('clips bands to the window and drops those outside it', () => {
    const c = whyChart(
      base({
        heating: [
          { start: -500, end: 200 },
          { start: 2000, end: 3000 },
          { start: 900, end: 5000 },
        ],
        windows: [{ start: 400, end: 600 }],
      }),
    );
    expect(c.bands).toEqual([
      { kind: 'heating', x: 0, w: 20 },
      { kind: 'heating', x: 90, w: 10 },
      { kind: 'window', x: 40, w: 20 },
    ]);
  });

  it('gives a very short band at least one pixel', () => {
    const c = whyChart(base({ windows: [{ start: 500, end: 501 }] }));
    expect(c.bands[0].w).toBe(1);
  });

  it('clamps the cursor into the chart', () => {
    expect(whyChart(base({ at: -50 })).cursorX).toBe(0);
    expect(whyChart(base({ at: 250 })).cursorX).toBe(25);
    expect(whyChart(base({ at: 9999 })).cursorX).toBe(100);
  });

  it('has five x ticks spread across the width', () => {
    const c = whyChart(base());
    expect(c.xTicks.map((t) => t.x)).toEqual([0, 25, 50, 75, 100]);
    for (const t of c.xTicks) expect(t.label).toMatch(/\d/);
  });
});
