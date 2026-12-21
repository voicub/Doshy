import { describe, expect, test } from 'vitest';
import { discoverHealth } from '@/features/health/domain/health-discovery.utils';
import { goalFromInput, goalInput, goalToInput } from '@/features/health/domain/health-goals.utils';
import {
  convertSeries,
  personTrends,
  trendEntities,
  type SeriesLike,
} from '@/features/health/domain/health-person-trends.utils';
import { statesAt, type PastSeries } from '@/features/health/domain/health-replay.utils';
import { summarise } from '@/features/health/domain/health-summary.utils';
import { NOW, appleHealth, st, states } from '@test/features/health/health.fixture';

const DAY = 86_400_000;
const house = () => ({
  ...states(
    st('person.v', 'home', { device_trackers: ['device_tracker.vp'] }),
    st('device_tracker.vp', 'home'),
  ),
  ...appleHealth('vp'),
});
const person = () => discoverHealth(house()).people[0];

/** A 30 day hourly series: a total that climbs to a peak each day (steps), or a flat reading (heart rate). */
function series(kind: 'steps' | 'hr', unit?: string): SeriesLike {
  const t: number[] = [];
  const v: number[] = [];
  for (let d = 29; d >= 0; d--)
    for (let h = 0; h < 24; h++) {
      const at = NOW - d * DAY - (12 - h) * 3_600_000;
      if (at > NOW) continue;
      t.push(at);
      v.push(kind === 'steps' ? h * 400 : 60 + (h % 12));
    }
  return {
    kind: 'numeric',
    t,
    v,
    lo: v.map((x) => x - 1),
    hi: v.map((x) => x + 1),
    stepMs: 3_600_000,
    unit,
  };
}

describe('trends of a person', () => {
  test('daily maxima for totals, stats, streaks, a 24 hour line and the range', () => {
    const t = personTrends(
      person(),
      {
        'sensor.vp_health_steps': series('steps', 'steps'),
        'sensor.vp_heart_rate': series('hr', 'bpm'),
      },
      { steps: 8000 },
      { now: NOW, tzMin: 0 },
    );
    const steps = t.steps;
    expect(steps?.buckets).toHaveLength(30);
    expect(steps?.week.days).toBeGreaterThanOrEqual(6);
    expect(steps?.streak).not.toBeNull();
    expect(steps?.line.v.length).toBeGreaterThan(5);
    const hr = t.heart_rate;
    expect(hr?.range24h?.[0]).toBeLessThan(hr?.range24h?.[1] ?? 0);
    expect(hr?.zones?.total).toBeGreaterThan(0);
    expect(hr?.streak).toBeNull();
  });

  test('a series in another unit is converted; one in an unknown unit is dropped', () => {
    const km = convertSeries('distance', {
      t: [1],
      v: [2],
      lo: [2],
      hi: [2],
      stepMs: 1,
      unit: 'km',
    });
    expect(km?.v).toEqual([2000]);
    expect(
      convertSeries('distance', { t: [1], v: [2], lo: [2], hi: [2], stepMs: 1, unit: 'parsec' }),
    ).toBeNull();
    const t = personTrends(
      person(),
      { 'sensor.vp_walking_running_distance': { ...series('hr', 'parsec') } },
      {},
      { now: NOW },
    );
    expect(t.distance).toBeUndefined();
  });

  test('a state series is ignored; no series means no trends', () => {
    expect(
      personTrends(person(), { 'sensor.vp_heart_rate': { kind: 'state' } }, {}, { now: NOW }),
    ).toEqual({});
    expect(personTrends(person(), {}, {}, { now: NOW })).toEqual({});
  });

  test('only the trend metrics with a reading are asked for, once each', () => {
    const p = person();
    const ids = trendEntities([p, p], (e) => e !== 'sensor.vp_weight');
    expect(ids).toContain('sensor.vp_health_steps');
    expect(ids).not.toContain('sensor.vp_weight');
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('sensor.vp_exercise_time');
  });
});

describe('a past moment from history', () => {
  const at = NOW - 3 * DAY;
  const p = person();
  const matches = Object.values(p.metrics).flatMap((m) => (m ? [m] : []));
  const live = house();

  test('the states at that moment, from the series, summarised by the same code', () => {
    const past: Record<string, PastSeries> = {
      'sensor.vp_health_steps': {
        kind: 'numeric',
        t: [at - 3_600_000, at],
        v: [100, 150],
        hi: [120, 200],
        stepMs: 3_600_000,
        unit: 'steps',
      },
      'sensor.vp_heart_rate': {
        kind: 'numeric',
        t: [at - 3_600_000, at],
        v: [60, 66],
        stepMs: 3_600_000,
        unit: 'bpm',
      },
    };
    const s = statesAt(live, matches, past, at);
    expect(s['sensor.vp_health_steps'].state).toBe('200'); // a total takes the bucket maximum
    expect(s['sensor.vp_heart_rate'].state).toBe('66');
    expect(s['sensor.vp_weight'].state).toBe('unavailable'); // no series: nothing is guessed
    const sum = summarise(p, s, {}, { now: at });
    expect(sum.readings.steps?.value).toBe(200);
    expect(sum.readings.weight?.available).toBe(false);
    expect(sum.readings.steps?.ageMs).toBeLessThan(2 * 3_600_000);
  });

  test('a gap before the moment makes the entity unavailable; a state series gives the held word', () => {
    const s = statesAt(
      live,
      matches,
      {
        'sensor.vp_heart_rate': { kind: 'numeric', t: [at - 10 * DAY], v: [60], stepMs: 3_600_000 },
        'sensor.vp_sleep_duration': { kind: 'state', t: [at - DAY, at + DAY], s: ['400', '500'] },
      },
      at,
    );
    expect(s['sensor.vp_heart_rate'].state).toBe('unavailable');
    expect(s['sensor.vp_sleep_duration'].state).toBe('400');
  });
});

describe('goal units', () => {
  test('typed in the unit people think in, stored in the base unit', () => {
    expect(goalFromInput('distance', '5', 'metric')).toBe(5000);
    expect(goalFromInput('distance', '3,1', 'imperial')).toBeCloseTo(4988.9, 0);
    expect(goalFromInput('sleep', '7.5', 'metric')).toBe(450);
    expect(goalFromInput('steps', '8000', 'metric')).toBe(8000);
    expect(goalFromInput('steps', '', 'metric')).toBeNull();
    expect(goalFromInput('steps', '-4', 'metric')).toBeNull();
    expect(goalFromInput('heart_rate', '60', 'metric')).toBeNull();
    expect(goalToInput('distance', 5000, 'metric')).toBe(5);
    expect(goalToInput('sleep', 480, 'metric')).toBe(8);
    expect(goalInput('water', 'imperial')?.unit).toBe('fl oz');
  });
});
