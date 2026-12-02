import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMFORT,
  DEFAULT_LEAK,
  DEFAULT_OVERHEAT,
  isThermalMetric,
  resolveThermal,
  sanitizeRoomSensors,
  sanitizeThermal,
  setRoomSensor,
  withThermal,
  withThermalPatch,
} from '@/features/thermal/domain/thermal.model';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

describe('isThermalMetric', () => {
  it('accepts the seven metrics only', () => {
    expect(isThermalMetric('power')).toBe(true);
    expect(isThermalMetric('pressure')).toBe(false);
    expect(isThermalMetric(3)).toBe(false);
  });
});

describe('sanitizeThermal', () => {
  it('is undefined for anything that is not a record or holds nothing', () => {
    expect(sanitizeThermal(undefined)).toBeUndefined();
    expect(sanitizeThermal('x')).toBeUndefined();
    expect(sanitizeThermal([])).toBeUndefined();
    expect(sanitizeThermal({})).toBeUndefined();
    expect(sanitizeThermal({ comfort: { tempMin: 'cold' } })).toBeUndefined();
  });

  it('clamps numbers into their bounds', () => {
    const t = sanitizeThermal({
      comfort: { tempMin: -50, tempMax: 99, co2Max: 100 },
      leak: { openFraction: 5, ventScale: 0, windMs: 99, pricePerKwh: -1 },
      overheat: { limit: 5, glassG: 2 },
    });
    expect(t?.comfort).toEqual({ tempMin: 5, tempMax: 40, co2Max: 400 });
    expect(t?.leak).toEqual({ openFraction: 1, ventScale: 0.2, windMs: 15, pricePerKwh: 0 });
    expect(t?.overheat).toEqual({ limit: 18, glassG: 0.9 });
  });

  it('drops unknown keys, non numbers and NaN', () => {
    const t = sanitizeThermal({
      comfort: { tempMin: 18, evil: 1, humMax: '70', humMin: NaN, co2Max: Infinity },
      extra: { a: 1 },
    });
    expect(t).toEqual({ comfort: { tempMin: 18 } });
  });

  it('keeps a valid mass and drops an invalid one', () => {
    expect(sanitizeThermal({ overheat: { mass: 'heavy' } })).toEqual({
      overheat: { mass: 'heavy' },
    });
    expect(sanitizeThermal({ overheat: { mass: 'lead' } })).toBeUndefined();
    expect(sanitizeThermal({ overheat: { mass: 'light', limit: 30 } })?.overheat).toEqual({
      limit: 30,
      mass: 'light',
    });
  });

  it('drops the low end of a crossed comfort band', () => {
    expect(sanitizeThermal({ comfort: { tempMin: 25, tempMax: 20 } })?.comfort).toEqual({
      tempMax: 20,
    });
    expect(sanitizeThermal({ comfort: { humMin: 50, humMax: 50 } })?.comfort).toEqual({
      humMax: 50,
    });
  });

  it('keeps a valid band whole', () => {
    expect(sanitizeThermal({ comfort: { tempMin: 18, tempMax: 22 } })?.comfort).toEqual({
      tempMin: 18,
      tempMax: 22,
    });
  });
});

describe('resolveThermal', () => {
  it('gives the documented defaults for a plan without settings', () => {
    const r = resolveThermal({});
    expect(r.comfort).toEqual(DEFAULT_COMFORT);
    expect(r.leak).toEqual(DEFAULT_LEAK);
    expect(r.overheat).toEqual(DEFAULT_OVERHEAT);
  });

  it('overrides only what the plan sets', () => {
    const r = resolveThermal({ thermal: { comfort: { tempMax: 26 }, leak: { pricePerKwh: 0.3 } } });
    expect(r.comfort).toEqual({ ...DEFAULT_COMFORT, tempMax: 26 });
    expect(r.leak.pricePerKwh).toBe(0.3);
    expect(r.leak.windMs).toBe(DEFAULT_LEAK.windMs);
  });

  it('falls back to both default ends when a merged band crosses', () => {
    // tempMin 28 alone is valid by itself but is above the default max of 24
    const r = resolveThermal({ thermal: { comfort: { tempMin: 28, humMin: 70 } } });
    expect(r.comfort.tempMin).toBe(DEFAULT_COMFORT.tempMin);
    expect(r.comfort.tempMax).toBe(DEFAULT_COMFORT.tempMax);
    expect(r.comfort.humMin).toBe(DEFAULT_COMFORT.humMin);
    expect(r.comfort.humMax).toBe(DEFAULT_COMFORT.humMax);
  });

  it('cleans garbage before resolving', () => {
    const r = resolveThermal({ thermal: { comfort: { tempMin: 'x' } } as never });
    expect(r.comfort).toEqual(DEFAULT_COMFORT);
  });
});

describe('sanitizeRoomSensors', () => {
  it('keeps well formed entity ids for the known keys', () => {
    expect(
      sanitizeRoomSensors({ co2: 'sensor.office_co2', light: 'sensor.lux', noise: 'sensor.db' }),
    ).toEqual({ co2: 'sensor.office_co2', light: 'sensor.lux', noise: 'sensor.db' });
  });

  it('drops unknown keys, malformed ids, non strings and over long ids', () => {
    expect(sanitizeRoomSensors({ temperature: 'sensor.t' })).toBeUndefined();
    expect(sanitizeRoomSensors({ co2: 'Sensor.Co2' })).toBeUndefined();
    expect(sanitizeRoomSensors({ co2: 'nodot' })).toBeUndefined();
    expect(sanitizeRoomSensors({ co2: 5 })).toBeUndefined();
    expect(sanitizeRoomSensors({ co2: `sensor.${'a'.repeat(260)}` })).toBeUndefined();
    expect(sanitizeRoomSensors({ co2: 'sensor.ok', light: '../x' })).toEqual({ co2: 'sensor.ok' });
  });

  it('is undefined for non records', () => {
    expect(sanitizeRoomSensors(null)).toBeUndefined();
    expect(sanitizeRoomSensors('sensor.a')).toBeUndefined();
  });
});

describe('withThermal', () => {
  it('returns the same object when a plan has neither field', () => {
    const plan = makePlan({ rooms: [makeRoom()] });
    expect(withThermal(plan)).toBe(plan);
  });

  it('returns the same object when everything is already valid', () => {
    const plan = makePlan({
      thermal: { comfort: { tempMin: 18, tempMax: 22 } },
      rooms: [makeRoom({ sensors: { co2: 'sensor.co2' } })],
    });
    expect(withThermal(plan)).toBe(plan);
  });

  it('cleans plan.thermal and keeps the rest of the plan', () => {
    const plan = makePlan({
      rooms: [makeRoom()],
      thermal: { comfort: { tempMin: 1, junk: 1 } } as never,
    });
    const out = withThermal(plan);
    expect(out.thermal).toEqual({ comfort: { tempMin: 5 } });
    expect(out.rooms).toBe(plan.rooms);
  });

  it('removes plan.thermal when nothing valid is left', () => {
    const plan = makePlan({ thermal: { comfort: { tempMin: 'x' } } as never });
    const out = withThermal(plan);
    expect('thermal' in out).toBe(false);
  });

  it('cleans room.sensors and leaves other rooms untouched', () => {
    const good = makeRoom({ id: 'g', sensors: { light: 'sensor.lux' } });
    const bad = makeRoom({ id: 'b', sensors: { co2: 'NOPE', noise: 'sensor.db' } as never });
    const dead = makeRoom({ id: 'd', sensors: { co2: 'NOPE' } as never });
    const plain = makeRoom({ id: 'p' });
    const out = withThermal(makePlan({ rooms: [good, bad, dead, plain] }));
    expect(out.rooms[0]).toBe(good);
    expect(out.rooms[1].sensors).toEqual({ noise: 'sensor.db' });
    expect('sensors' in out.rooms[2]).toBe(false);
    expect(out.rooms[3]).toBe(plain);
  });
});

describe('withThermalPatch', () => {
  it('merges the patch over the existing settings', () => {
    const plan = makePlan({ thermal: { comfort: { tempMin: 18 }, leak: { windMs: 3 } } });
    const out = withThermalPatch(plan, { comfort: { tempMax: 23 }, overheat: { limit: 28 } });
    expect(out.thermal).toEqual({
      comfort: { tempMin: 18, tempMax: 23 },
      leak: { windMs: 3 },
      overheat: { limit: 28 },
    });
  });

  it('does not mutate the original plan', () => {
    const plan = makePlan({ thermal: { comfort: { tempMin: 18 } } });
    withThermalPatch(plan, { comfort: { tempMin: 20 } });
    expect(plan.thermal).toEqual({ comfort: { tempMin: 18 } });
  });

  it('clamps patched values', () => {
    expect(withThermalPatch(makePlan(), { leak: { windMs: 100 } }).thermal).toEqual({
      leak: { windMs: 15 },
    });
  });

  it('removes the field when the result is empty', () => {
    const out = withThermalPatch(makePlan({ thermal: { comfort: { tempMin: 18 } } }), {
      comfort: { tempMin: undefined },
    });
    expect('thermal' in out).toBe(false);
  });
});

describe('setRoomSensor', () => {
  it('sets, replaces and clears one key', () => {
    const a = setRoomSensor(undefined, 'co2', 'sensor.co2');
    expect(a).toEqual({ co2: 'sensor.co2' });
    const b = setRoomSensor(a, 'light', 'sensor.lux');
    expect(b).toEqual({ co2: 'sensor.co2', light: 'sensor.lux' });
    expect(setRoomSensor(b, 'co2', 'sensor.other')).toEqual({
      co2: 'sensor.other',
      light: 'sensor.lux',
    });
    expect(setRoomSensor(b, 'co2', undefined)).toEqual({ light: 'sensor.lux' });
  });

  it('is undefined when the last sensor is cleared or the id is malformed', () => {
    expect(setRoomSensor({ noise: 'sensor.db' }, 'noise', undefined)).toBeUndefined();
    expect(setRoomSensor(undefined, 'co2', 'bad id')).toBeUndefined();
  });
});
