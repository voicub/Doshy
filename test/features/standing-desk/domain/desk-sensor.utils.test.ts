import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  MIN_STROKE,
  SENSOR_DESK_SPEED,
  deskPhase,
  deskSensorCfg,
  isDeskSensor,
  isLikelySensor,
  sensorTarget,
  strokeSeconds,
  withSensorSetting,
} from '@/features/standing-desk/domain/desk-sensor.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

const R = { lo: 0.725, hi: 1.25 }; // the worktop on legs kind
const state = (s: string, device_class?: string): HAState => ({
  entity_id: 'binary_sensor.desk',
  state: s,
  attributes: { device_class },
});

describe('the sensor settings of a desk', () => {
  it('default to the presets of the kind and the speed of typical motorised legs', () => {
    expect(deskSensorCfg(undefined, R)).toEqual({
      sit: 0.725,
      stand: 1.1,
      speed: SENSOR_DESK_SPEED,
      invert: false,
    });
  });

  it('read stored values kept inside the legs travel, garbage as the default', () => {
    const cfg = deskSensorCfg({ deskSit: 0.1, deskStand: 9, deskSpeed: 'fast', deskInvert: 1 }, R);
    expect(cfg).toEqual({ sit: 0.725, stand: 1.25, speed: SENSOR_DESK_SPEED, invert: false });
  });

  it('keep the standing height at least a stroke above the sitting height', () => {
    const near = withSensorSetting(undefined, R, 'deskStand', 0.73);
    const cfg = deskSensorCfg(near, R);
    expect(cfg.stand - cfg.sit).toBeGreaterThanOrEqual(MIN_STROKE - 1e-9);
    const up = deskSensorCfg(withSensorSetting(undefined, R, 'deskSit', 1.2), R);
    expect(up.sit).toBeCloseTo(1.05, 3);
    expect(up.stand).toBeCloseTo(1.1, 3);
  });

  it('keep the speed inside what a desk can do', () => {
    expect(deskSensorCfg(withSensorSetting(undefined, R, 'deskSpeed', 5), R).speed).toBe(0.2);
    expect(deskSensorCfg(withSensorSetting(undefined, R, 'deskSpeed', 0), R).speed).toBe(0.005);
  });

  it('store only what differs from the defaults, and nothing at all when everything is default', () => {
    const p1 = withSensorSetting(undefined, R, 'deskInvert', true);
    expect(p1).toEqual({ deskInvert: true });
    expect(withSensorSetting(p1, R, 'deskInvert', false)).toBeUndefined();
    const p2 = withSensorSetting({ height: 1, deskSpeed: 0.05 }, R, 'deskSpeed', SENSOR_DESK_SPEED);
    expect(p2).toEqual({ height: 1 });
  });

  it('survive the plan migration and a JSON round trip on the item', () => {
    const params = withSensorSetting(
      withSensorSetting(undefined, R, 'deskInvert', true),
      R,
      'deskStand',
      1.15,
    );
    const item = {
      id: 'd1',
      kind: 'sd_worktop_alex_180x70',
      x: 1,
      y: 1,
      rot: 0,
      w: 1.8,
      d: 0.7,
      h: 1.25,
      entity: 'binary_sensor.desk',
      params,
    } as Item;
    const plan = makePlan({ items: [item] });
    const saved = JSON.parse(JSON.stringify({ plan }));
    const next = migratePlanState(saved, STARTER_VERSION);
    expect(next.plan?.items[0].params).toEqual({ deskInvert: true, deskStand: 1.15 });
    expect(deskSensorCfg(next.plan?.items[0].params, R)).toMatchObject({
      stand: 1.15,
      invert: true,
    });
  });
});

describe('what the sensor asks for', () => {
  const cfg = deskSensorCfg(undefined, R);
  it('is standing when it is on and sitting when it is off', () => {
    expect(sensorTarget(state('on'), cfg)).toBe(1.1);
    expect(sensorTarget(state('off'), cfg)).toBe(0.725);
  });

  it('swaps when reversed', () => {
    const rev = { ...cfg, invert: true };
    expect(sensorTarget(state('on'), rev)).toBe(0.725);
    expect(sensorTarget(state('off'), rev)).toBe(1.1);
  });

  it('is nothing while the sensor is unavailable, unknown or missing', () => {
    expect(sensorTarget(state('unavailable'), cfg)).toBeNull();
    expect(sensorTarget(state('unknown'), cfg)).toBeNull();
    expect(sensorTarget(undefined, cfg)).toBeNull();
  });
});

describe('the tip of a desk that follows a sensor', () => {
  const cfg = deskSensorCfg(undefined, R);
  it('says Rising and Lowering while the drawn height is on its way, then where it stopped', () => {
    expect(deskPhase({ shown: 0.9, aim: 1.1, cfg, known: true })).toBe('rising');
    expect(deskPhase({ shown: 0.9, aim: 0.725, cfg, known: true })).toBe('lowering');
    expect(deskPhase({ shown: 1.1, aim: 1.1, cfg, known: true })).toBe('standing');
    expect(deskPhase({ shown: 0.725, aim: 0.725, cfg, known: true })).toBe('sitting');
  });

  it('says the sensor is unavailable whatever the heights are', () => {
    expect(deskPhase({ shown: 1.1, aim: 1.1, cfg, known: false })).toBe('unavailable');
  });

  it('gives a stroke time from the travel and the leg speed', () => {
    expect(strokeSeconds(cfg)).toBe(Math.round((1.1 - 0.725) / 0.038 + 1.5));
  });
});

describe('which entities a desk can follow', () => {
  it('knows a contact sensor by its domain, not a height sensor or a cover', () => {
    expect(isDeskSensor('binary_sensor.desk')).toBe(true);
    expect(isDeskSensor('sensor.desk_height')).toBe(false);
    expect(isDeskSensor('cover.desk')).toBe(false);
    expect(isDeskSensor(undefined)).toBe(false);
  });

  it('lists door, window, opening, occupancy, moving and running sensors first', () => {
    for (const c of ['door', 'window', 'opening', 'garage_door', 'occupancy', 'moving', 'running'])
      expect(isLikelySensor(state('on', c)), c).toBe(true);
    expect(isLikelySensor(state('on', 'battery'))).toBe(false);
    expect(isLikelySensor(state('on'))).toBe(false);
  });
});
