import { describe, expect, it } from 'vitest';
import { explainCold, type ColdInput } from '@/features/thermal/domain/cold-causes.utils';
import type { Series } from '@/features/live/domain/stats.utils';

const H = 3_600_000;
const MIN = 60_000;
// 03:00 local on the night of 10 January; times below are local clock times so the titles read the same everywhere.
const at = new Date(2026, 0, 10, 3, 0).getTime();
const clock = (h: number, m = 0) => new Date(2026, 0, h < 12 && h < 8 ? 10 : 9, h, m).getTime();

const num = (...pts: [number, number][]): Series => ({
  kind: 'num',
  t: pts.map((p) => p[0]),
  v: pts.map((p) => p[1]),
});
const states = (...pts: [number, string][]): Series => ({
  kind: 'state',
  changes: pts.map(([t, s]) => ({ t, s })),
});
/** Hourly samples of one value from 19:00 the evening before to 03:00. */
const flat = (v: number): Series =>
  num(
    ...[19, 20, 21, 22, 23, 24, 25, 26, 27].map((h): [number, number] => [
      clock(19) + (h - 19) * H,
      v,
    ]),
  );

const base: ColdInput = {
  at,
  room: { id: 'bed', name: 'Bedroom' },
  temp: undefined,
  windows: [],
  comfort: { tempMin: 19 },
};
const windowOpen = (id: string, fromMin: number, toMin: number): ColdInput['windows'][number] => ({
  id,
  label: 'Window',
  exterior: true,
  series: states([clock(20), 'off'], [at - fromMin * MIN, 'on'], [at - toMin * MIN, 'off']),
});

describe('explainCold', () => {
  it('ranks a confirmed open window first and says how it was confirmed', () => {
    const r = explainCold({
      ...base,
      temp: num([clock(20), 20], [clock(2, 10), 19.8], [clock(2, 40), 18.6], [at, 18.5]),
      windows: [windowOpen('w', 50, 20)],
      outdoor: flat(3),
    });
    expect(r.causes[0]).toMatchObject({ kind: 'window', title: 'Window open 02:10 to 02:40' });
    expect(r.causes[0].detail).toContain('confirms');
    expect(r.causes[0].score).toBeCloseTo(0.65, 6);
    expect(r.drop).toBeCloseTo(1.5, 9);
    expect(r.belowComfort).toBe(true);
    expect(r.summary).toBe(
      'At 03:00 the bedroom was 18.5 C (1.5 K colder than 6 hours before). Most likely: window open 02:10 to 02:40.',
    );
  });

  it('ignores interior windows and a window that stayed shut', () => {
    const shut: ColdInput['windows'][number] = {
      id: 's',
      label: 'Window',
      exterior: true,
      series: states([clock(20), 'off']),
    };
    const inner = { ...windowOpen('i', 50, 20), exterior: false };
    const r = explainCold({ ...base, temp: flat(21), windows: [shut, inner] });
    expect(r.causes).toEqual([]);
  });

  it('blames the heating when it was off and the room is under its setpoint', () => {
    const r = explainCold({
      ...base,
      temp: num([clock(20), 20], [clock(1), 19], [at, 17]),
      setpoint: num([clock(20), 20]),
      heating: states([clock(20), 'heating'], [clock(1), 'off']),
    });
    expect(r.causes[0]).toMatchObject({ kind: 'heating-off', from: clock(1) });
    expect(r.causes[0].detail).toContain('Heating was off since 01:00');
    expect(r.causes[0].score).toBeCloseTo(0.7, 6);
  });

  it('finds a night setback in the setpoint', () => {
    const r = explainCold({
      ...base,
      temp: num([clock(20), 20], [clock(23), 19], [at, 17.5]),
      setpoint: num([clock(20), 21], [clock(23), 16]),
    });
    expect(r.causes[0]).toMatchObject({
      kind: 'setback',
      title: 'Heating was set to 16 C at night',
    });
    expect(r.summary).toContain('Most likely: heating was set to 16 C at night.');
  });

  it('says the heating could not keep up when it ran all hour', () => {
    const r = explainCold({
      ...base,
      temp: num([clock(20), 20], [clock(2), 19.9], [at, 18.5]),
      setpoint: num([clock(20), 21]),
      heating: states([clock(20), 'heat']),
      outdoor: flat(-4),
    });
    const short = r.causes.find((c) => c.kind === 'heating-short');
    expect(short?.title).toBe('Heating was running but could not keep up');
    expect(short?.detail).toContain('outdoor -4.0 C');
    expect(r.causes.some((c) => c.kind === 'heating-off')).toBe(false);
  });

  it('reports nothing unusual for a warm, steady room', () => {
    const r = explainCold({
      ...base,
      temp: flat(21),
      setpoint: flat(21),
      heating: states([clock(20), 'off']),
      outdoor: flat(10),
      windows: [windowOpen('w', 500, 480)],
    });
    expect(r.causes).toEqual([]);
    expect(r.summary).toBe('At 03:00 the bedroom was 21.0 C. Nothing unusual stands out.');
  });

  it('has a single no-data cause when the sensor had no reading', () => {
    for (const temp of [undefined, num([at - 7 * H, 20])]) {
      const r = explainCold({ ...base, temp, outdoor: flat(-5) });
      expect(r.causes).toHaveLength(1);
      expect(r.causes[0]).toMatchObject({ kind: 'no-data', score: 1 });
      expect(r.summary).toBe('At 03:00 the bedroom sensor had no reading then.');
      expect(r.temp).toBeUndefined();
    }
  });

  it('ranks by score with the fixed rule order and never returns more than five', () => {
    const everything: ColdInput = {
      ...base,
      temp: num([clock(20), 20], [clock(23), 18], [clock(2, 10), 16], [at, 15]),
      setpoint: num([clock(20), 20], [clock(23), 16]),
      heating: states([clock(20), 'heating'], [clock(1), 'off']),
      outdoor: flat(-4),
      windows: [windowOpen('w', 50, 20)],
      sunElevation: () => -10,
    };
    const r = explainCold(everything);
    expect(r.causes.map((c) => c.kind)).toEqual([
      'setback',
      'window',
      'heating-off',
      'outdoor',
      'no-sun',
    ]);
    const scores = r.causes.map((c) => c.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));

    const many = explainCold({
      ...everything,
      windows: [10, 20, 30, 40, 50, 60, 70].map((m, i) => windowOpen(`w${i}`, m + 60, 60)),
    });
    expect(many.causes).toHaveLength(5);
  });

  it('merges the intervals of one window into its strongest one', () => {
    const w = {
      id: 'w',
      label: 'Window',
      exterior: true,
      series: states(
        [clock(20), 'off'],
        [clock(22), 'on'],
        [clock(22, 5), 'off'],
        [clock(1), 'on'],
        [clock(1, 50), 'off'],
      ),
    };
    const r = explainCold({ ...base, temp: num([clock(20), 20], [at, 17]), windows: [w] });
    expect(r.causes.filter((c) => c.kind === 'window')).toHaveLength(1);
    expect(r.causes[0].title).toBe('Window open 01:00 to 01:50');
  });

  it('compares with the same room on the previous days', () => {
    const r = explainCold({
      ...base,
      temp: num([clock(20), 20], [at, 17.2]),
      typical: [num([at - 24 * H - H, 20]), num([at - 48 * H - H, 19])],
    });
    expect(r.usual).toBeCloseTo(19.5, 9);
    expect(r.summary).toContain('was 17.2 C, usually 19.5 C at this time');
  });

  it('never writes dashes of any kind other than a minus sign', () => {
    const r = explainCold({
      ...base,
      temp: num([clock(20), 20], [at, 17]),
      outdoor: flat(-4),
      setpoint: num([clock(20), 16]),
    });
    expect(r.summary).not.toMatch(/[\u2012-\u2015]/);
    expect(r.causes.every((c) => !/[\u2012-\u2015]/.test(c.title + c.detail))).toBe(true);
  });
});
