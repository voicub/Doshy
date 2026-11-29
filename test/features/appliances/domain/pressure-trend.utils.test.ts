import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  classifyTendency,
  samplesFromSeries,
  stormWarning,
  tendencyArrow,
  trend3h,
  zambretti,
  type Sample,
} from '@/features/appliances/domain/pressure-trend.utils';

const near = (a: number, b: number, eps = 0.01) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);

// ---- tendency ----------------------------------------------------------------------------------------------------------------------------------

test('the Met Office tendency bands, at and either side of every boundary', () => {
  const label = (d: number) => classifyTendency(d).label;
  assert.equal(label(0), 'steady');
  assert.equal(label(0.04), 'steady');
  assert.equal(label(-0.04), 'steady');
  assert.equal(label(0.1), 'rising slowly');
  assert.equal(label(1.5), 'rising slowly');
  assert.equal(label(1.54), 'rising slowly');
  assert.equal(label(1.6), 'rising');
  assert.equal(label(3.5), 'rising');
  assert.equal(label(3.6), 'rising quickly');
  assert.equal(label(6.0), 'rising quickly');
  assert.equal(label(6.04), 'rising quickly');
  assert.equal(label(6.1), 'rising very rapidly');
  assert.equal(label(25), 'rising very rapidly');
  assert.equal(label(-0.1), 'falling slowly');
  assert.equal(label(-1.5), 'falling slowly');
  assert.equal(label(-1.6), 'falling');
  assert.equal(label(-3.5), 'falling');
  assert.equal(label(-3.6), 'falling quickly');
  assert.equal(label(-6.0), 'falling quickly');
  assert.equal(label(-6.1), 'falling very rapidly');
});

test('the readings between the published bands go to the nearer one', () => {
  assert.equal(classifyTendency(1.55).label, 'rising'); // 1.5 and 1.6 are the published edges; 1.55 reads 1.6 to a tenth
  assert.equal(classifyTendency(-3.55).label, 'falling quickly');
});

test("the tendency's direction, level and arrow agree", () => {
  const t = classifyTendency(-7);
  assert.equal(t.direction, 'falling');
  assert.equal(t.level, 4);
  assert.equal(tendencyArrow(t), '↓↓');
  assert.equal(tendencyArrow(classifyTendency(0)), '→');
  assert.equal(tendencyArrow(classifyTendency(0.5)), '↗');
  assert.equal(tendencyArrow(classifyTendency(2)), '↑');
});

const H = 3_600_000;
/** A pressure that falls `perHour` hPa an hour, sampled every `stepMin` minutes for `hours`. */
function ramp(
  hours: number,
  perHour: number,
  stepMin = 10,
  start = 1013,
  t0 = 1_700_000_000_000,
): Sample[] {
  const out: Sample[] = [];
  for (let m = 0; m <= hours * 60; m += stepMin)
    out.push({ t: t0 + m * 60_000, hpa: start + (perHour * m) / 60 });
  return out;
}

test('a steady fall of 1 hPa an hour is 3 hPa in three hours', () => {
  const t = trend3h(ramp(6, -1));
  near(t?.deltaHpa3h ?? NaN, -3, 1e-9);
  assert.equal(t?.label, 'falling');
});

test('only the last three hours count', () => {
  const early = ramp(3, -2, 10, 1030);
  const flat = ramp(3, 0, 10, 1024, early[early.length - 1].t).slice(1);
  assert.equal(trend3h([...early, ...flat])?.label, 'steady');
});

test('sparse, irregular samples are interpolated at the start of the window', () => {
  const t0 = 1_700_000_000_000;
  const t = trend3h([
    { t: t0, hpa: 1010 },
    { t: t0 + 5 * H, hpa: 1000 },
    { t: t0 + 6 * H, hpa: 999 },
  ]);
  // at 3 h before the end (t0 + 3 h) the line from 1010 (t0) to 1000 (t0 + 5 h) is at 1004
  near(t?.deltaHpa3h ?? NaN, 999 - 1004, 1e-9);
});

test('samples out of order or twice give the same answer as sorted ones', () => {
  const s = ramp(4, 1);
  assert.deepEqual(trend3h([...s].reverse()), trend3h(s));
  assert.deepEqual(trend3h([...s, ...s]), trend3h(s));
});

test('too little history is no tendency', () => {
  assert.equal(trend3h([]), undefined);
  assert.equal(trend3h([{ t: 0, hpa: 1013 }]), undefined);
  assert.equal(trend3h(ramp(2, -1)), undefined);
  assert.ok(trend3h(ramp(3, -1)) !== undefined);
  assert.equal(trend3h(ramp(2.5, -1)), undefined);
});

test('the latest value is held up to now', () => {
  const s = ramp(3, -1); // falls to 1010 and then nothing is recorded: Home Assistant only logs changes
  const now = s[s.length - 1].t + 3 * H;
  const t = trend3h(s, now);
  assert.equal(t?.label, 'steady'); // for the last three hours it has not moved
  assert.equal(trend3h(s, s[s.length - 1].t - 5 * H)?.label, 'falling'); // a clock behind the data does not move the window before it
});

test('implausible spikes are dropped, not averaged in', () => {
  const s = ramp(4, 0);
  s[10] = { ...s[10], hpa: 5 };
  s[12] = { ...s[12], hpa: Number.NaN };
  assert.equal(trend3h(s)?.label, 'steady');
});

test("history series become hPa samples in the sensor's unit", () => {
  const s = samplesFromSeries([1, 2, 3], [29.92, 29.9, 29.88], 'inHg');
  assert.equal(s.length, 3);
  near(s[0].hpa, 1013.2, 0.1);
  assert.deepEqual(samplesFromSeries([1], [5], '°C'), []);
  assert.equal(samplesFromSeries([1, 2], [1000], 'hPa').length, 1);
});

test('only a very rapid fall is a storm warning', () => {
  assert.equal(stormWarning(classifyTendency(-6.5)), true);
  assert.equal(stormWarning(classifyTendency(-6)), false);
  assert.equal(stormWarning(classifyTendency(7)), false);
  assert.equal(stormWarning(undefined), false);
});

// ---- Zambretti ---------------------------------------------------------------------------------------------------------------------------------
// Expected letters are worked out from the published formulas and lookup tables of the SAS "Zambretti Algorithm for Weather Forecasting" example
// (Z = 127 - 0.12 P falling, 144 - 0.13 P steady, 185 - 0.16 P rising; Z 1 to 9, 10 to 19, 20 to 32), with the pressures chosen so that no value sits on an integer.

const winter = { month: 1 };

test('known inputs give the published forecast', () => {
  assert.equal(zambretti(1010, -3, winter).letter, 'O'); // Z = 5.8 -> 5, "Showery, becoming more unsettled"
  assert.equal(zambretti(990, -3, winter).letter, 'V'); // 8.2 -> 8
  assert.equal(zambretti(1001, 0, winter).letter, 'K'); // 13.87 -> 13, "Fairly fine, showers likely"
  assert.equal(zambretti(1030, 0, winter).letter, 'A'); // 10.1 -> 10, "Settled fine"
  assert.equal(zambretti(1005, 3, winter).letter, 'G'); // 24.2 -> 24, "Fairly fine, possible showers early"
  assert.equal(zambretti(960, 3, winter).letter, 'Y'); // 31.4 -> 31, "Stormy, possibly improving"
  assert.equal(zambretti(1015, 3, winter).letter, 'C'); // 22.6 -> 22, "Becoming fine"
});

// Scott (2011, drkfs.net/zambretti.html, tables 1a to 1c) read the forecast letters off a real Negretti & Zambra dial at these sea-level pressures. The formulas are a straight-line
// fit of that dial, so a letter can be a step or two off but never further.
const DIAL_READINGS: Record<
  'falling' | 'steady' | 'rising',
  { change: number; rows: string; points: [string, number][] }
> = {
  falling: {
    change: -3,
    rows: 'ABDHORUVX',
    points: [
      ['A', 1050],
      ['B', 1040],
      ['D', 1024],
      ['H', 1018],
      ['O', 1010],
      ['R', 1004],
      ['U', 998],
      ['V', 991],
      ['X', 985],
    ],
  },
  steady: {
    change: 0,
    rows: 'ABEKNPSWXZ',
    points: [
      ['A', 1033],
      ['B', 1023],
      ['E', 1014],
      ['K', 1008],
      ['N', 1000],
      ['P', 994],
      ['S', 989],
      ['W', 981],
      ['X', 974],
      ['Z', 960],
    ],
  },
  rising: {
    change: 3,
    rows: 'ABCFGIJLMQTYZ',
    points: [
      ['A', 1030],
      ['B', 1022],
      ['C', 1012],
      ['F', 1007],
      ['G', 1000],
      ['I', 995],
      ['J', 990],
      ['L', 984],
      ['M', 978],
      ['Q', 970],
      ['T', 965],
      ['Y', 959],
      ['Z', 947],
    ],
  },
};

test('the formulas follow a real Zambretti dial within two steps and mostly exactly', () => {
  let exact = 0;
  let total = 0;
  for (const { change, rows, points } of Object.values(DIAL_READINGS)) {
    for (const [letter, hpa] of points) {
      const off = Math.abs(
        rows.indexOf(zambretti(hpa, change, winter).letter) - rows.indexOf(letter),
      );
      assert.ok(off <= 2, `${letter} at ${hpa} hPa came out ${off} steps away`);
      total++;
      if (off === 0) exact++;
    }
  }
  assert.ok(exact / total >= 0.6, `${exact} of ${total} exact`);
});

test('the outcome comes with plain English and the scale it was read on', () => {
  const z = zambretti(1030, 0, winter);
  assert.equal(z.scale, 'steady');
  assert.ok(z.text.length > 0);
  assert.equal(zambretti(1010, -3, winter).scale, 'falling');
  assert.equal(zambretti(1010, 3, winter).scale, 'rising');
});

test('the scale is chosen at 1.6 hPa in three hours', () => {
  assert.equal(zambretti(1000, 1.59, winter).scale, 'steady');
  assert.equal(zambretti(1000, 1.6, winter).scale, 'rising');
  assert.equal(zambretti(1000, -1.59, winter).scale, 'steady');
  assert.equal(zambretti(1000, -1.6, winter).scale, 'falling');
});

test('higher pressure never forecasts worse weather on the same scale', () => {
  for (const delta of [-3, 0, 3]) {
    let last = 'Z';
    for (let p = 940; p <= 1060; p += 1) {
      const letter = zambretti(p, delta, winter).letter;
      assert.ok(letter <= last, `${p} hPa, change ${delta}: ${letter} after ${last}`);
      last = letter;
    }
  }
});

test('a wind from the south is worse, from the north no change, from the east or west one step', () => {
  const at = (windFromDeg: number) => zambretti(1010, -3, { ...winter, windFromDeg }).letter;
  assert.equal(at(0), 'O'); // Z 5
  assert.equal(at(90), 'R'); // 6
  assert.equal(at(270), 'R');
  assert.equal(at(180), 'U'); // 7
  assert.equal(zambretti(1010, -3, winter).letter, at(0)); // no wind reading = no correction
});

test('in the southern hemisphere the wind and the seasons turn round', () => {
  // January is summer there: a falling barometer reads one step worse than in a northern January (5 + 1)
  assert.equal(zambretti(1010, -3, { month: 1, hemisphere: 'south' }).letter, 'R');
  assert.equal(zambretti(1010, -3, { month: 7, hemisphere: 'south' }).letter, 'O');
  // a wind from the north there is the warm one: it counts as the "south" wind of the north (+2)
  assert.equal(zambretti(1010, -3, { month: 1, hemisphere: 'south', windFromDeg: 0 }).letter, 'V');
  assert.equal(
    zambretti(1010, -3, { month: 1, hemisphere: 'south', windFromDeg: 180 }).letter,
    'R',
  );
});

test('summer makes a rising barometer one step kinder and a falling one one step worse', () => {
  assert.equal(zambretti(1005, 3, { month: 7 }).letter, 'F'); // 24 - 1 = 23
  assert.equal(zambretti(1010, -3, { month: 7 }).letter, 'R'); // 5 + 1 = 6
  assert.equal(zambretti(1001, 0, { month: 7 }).letter, 'K'); // steady: none
});

test('outside what a scale was made for the nearest end is shown and flagged', () => {
  const low = zambretti(900, -3, winter); // falling is calibrated for 985 to 1050
  assert.equal(low.letter, 'X');
  assert.equal(low.extreme, true);
  const high = zambretti(1070, -3, winter);
  assert.equal(high.letter, 'A');
  assert.equal(high.extreme, true);
  assert.equal(zambretti(1010, -3, winter).extreme, false);
  assert.equal(zambretti(900, 3, { month: 1, windFromDeg: 180 }).letter, 'Z'); // the south wind cannot push past the last row
});
