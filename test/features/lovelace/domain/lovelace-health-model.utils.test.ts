import { expect, test } from 'vitest';
import { discoverHealth, peopleIn } from '@/features/lovelace/domain/health.adapter';
import {
  DASH,
  goalText,
  metricsFor,
  personView,
  type ViewOptions,
} from '@/features/lovelace/domain/lovelace-health-model.utils';

import { NOW, states } from '@test/features/lovelace/health.fixture';

const disc = discoverHealth(states, undefined, peopleIn(states));
const of = (entity: string) => {
  const health = disc.people.find((p) => p.person.entity === entity);
  if (!health) throw new Error(`no ${entity}`);
  return health;
};
const opts = (o: Partial<ViewOptions> = {}): ViewOptions => ({
  system: 'metric',
  goals: {},
  now: NOW,
  hidden: false,
  variant: 'rings',
  metrics: [],
  ...o,
});
const view = (entity: string, o: Partial<ViewOptions> = {}) =>
  personView(
    { health: of(entity), states, person: states[entity] as never, loose: disc.unassigned },
    opts(o),
  );

test('the rings of a phone with Apple Health sensors: steps first, progress against the default goal', () => {
  const v = view('person.ioana');
  expect(v.rings.map((r) => r.metric)).toEqual(['steps', 'distance']);
  expect(v.rings[0]).toMatchObject({ text: '7,412', goalText: 'of 8,000', reached: false });
  expect(v.rings[0].progress).toBeCloseTo(7412 / 8000, 3);
  expect(v.rings[1]).toMatchObject({ text: '5.61', unit: 'km', reached: true, progress: 1 });
  expect(v.activity).toEqual({ word: 'walking', label: 'Walking' });
  expect(v.fresh.text).toBe('Updated 1 min ago');
});

test('a phone with only the motion sensors (the _2 ids) still gives steps, distance and floors', () => {
  const v = view('person.radu');
  expect(v.rings.map((r) => r.metric)).toEqual(['steps', 'floors', 'distance']);
  expect(v.byMetric.steps?.entity).toBe('sensor.radus_iphone_steps_2');
  expect(v.byMetric.distance?.text).toBe('3.12');
  expect(v.activity?.word).toBe('stationary');
  expect(v.byMetric.heart_rate).toBeUndefined();
});

test('the owner goals win, and imperial units follow the card', () => {
  const v = view('person.ioana', { goals: { steps: 10000 }, system: 'imperial' });
  expect(v.rings[0].goalText).toBe('of 10,000');
  expect(v.rings[1]).toMatchObject({ unit: 'mi' });
  expect(goalText('distance', 5000, 'metric')).toBe('of 5 km');
  expect(goalText('sleep', 480, 'metric')).toBe('of 8 h');
});

test('sleep: last night as minutes, the stages as a bar', () => {
  const v = view('person.ioana', { variant: 'sleep' });
  expect(v.sleep?.asleep).toBe('7 h 21 min');
  expect(v.sleep?.stages.map((s) => [s.key, s.minutes])).toEqual([
    ['deep', 74],
    ['core', 262],
    ['rem', 88],
  ]);
  expect(view('person.radu').sleep).toBeNull();
});

test('a silent phone is "not reporting" and names what it has; a person with nothing says how to get data', () => {
  const mara = view('person.mara');
  expect(mara.empty?.title).toContain('not reporting');
  expect(mara.empty?.lines.join(' ')).toMatch(/steps, heart rate/);
  expect(mara.byMetric.steps).toMatchObject({ live: false, text: DASH });
  const tom = view('person.tom');
  expect(tom.empty?.title).toBe('No health sensors found for Tom.');
  expect(tom.empty?.lines.join(' ')).toContain('Apple Health Sensors');
  expect(view('person.ioana').empty).toBeNull();
});

test('vendor sensors nobody owns are named (ids only) so they can be chosen by hand', () => {
  const tom = view('person.tom');
  const text = tom.empty?.lines.join(' ') ?? '';
  expect(text).toContain('sensor.withings_weight');
  expect(text).toContain('sensor.garmin_resting_heart_rate');
  expect(text).not.toMatch(/78\.4|54\b/);
});

test('a manual choice puts any entity on a metric', () => {
  const manual = discoverHealth(states, undefined, peopleIn(states), {
    'person.tom': {
      weight: 'sensor.withings_weight',
      resting_heart_rate: 'sensor.garmin_resting_heart_rate',
    },
  });
  const health = manual.people.find((p) => p.person.entity === 'person.tom');
  if (!health) throw new Error('no tom');
  const v = personView({ health, states, person: undefined }, opts({ variant: 'summary' }));
  expect(v.byMetric.weight).toMatchObject({ text: '78.4', unit: 'kg', live: true });
  expect(v.byMetric.resting_heart_rate?.text).toBe('54');
  expect(v.empty).toBeNull();
});

test('a hidden person has no value anywhere in the view: no text, fraction, goal, stage, time or activity', () => {
  const v = view('person.ioana', { hidden: true, variant: 'summary' });
  const rings = view('person.ioana', { hidden: true });
  const sleep = view('person.ioana', { hidden: true, variant: 'sleep' });
  for (const part of [v, rings, sleep]) {
    const json = JSON.stringify({ ...part, summary: undefined });
    for (const secret of [
      '7412',
      '7,412',
      '5.61',
      '72',
      '441',
      '7 h',
      '74',
      '262',
      '88',
      'Walking',
      'of 8,000',
    ]) {
      // the metric names and ids may contain digits (none here); a value never may
      expect(json, secret).not.toContain(`"${secret}"`);
    }
    expect(json).not.toMatch(/7,412|5\.61|7 h 21|Walking/);
  }
  expect(rings.rings.every((r) => r.progress === 0 && r.text === DASH && r.goalText === '')).toBe(
    true,
  );
  expect(v.byMetric.steps).toMatchObject({ text: DASH, unit: '' });
  expect(v.byMetric.steps?.progress).toBeUndefined();
  expect(sleep.sleep).toBeNull();
  expect(v.activity).toBeNull();
});

test('the metrics of a variant: the owner list, else the variant default', () => {
  expect(metricsFor('rings', [])).toContain('steps');
  expect(metricsFor('summary', ['weight'])).toEqual(['weight']);
  expect(metricsFor('sleep', [])).toEqual(['sleep']);
});
