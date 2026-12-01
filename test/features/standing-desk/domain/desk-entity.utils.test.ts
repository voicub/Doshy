import { describe, expect, it } from 'vitest';
import {
  deskServiceCall,
  entityHeight,
  isDeskControllable,
} from '@/features/standing-desk/domain/desk-entity.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';

const R = { lo: 0.62, hi: 1.28 };
const st = (entity_id: string, state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id,
  state,
  attributes,
});

describe('entityHeight', () => {
  it('maps a cover position over the desk range', () => {
    expect(entityHeight(st('cover.desk', 'open', { current_position: 0 }), R)).toBe(0.62);
    expect(entityHeight(st('cover.desk', 'open', { current_position: 100 }), R)).toBe(1.28);
    expect(entityHeight(st('cover.desk', 'open', { current_position: 50 }), R)).toBe(0.95);
    expect(entityHeight(st('cover.desk', 'open', { current_position: 400 }), R)).toBe(1.28);
  });

  it('has no height for a cover that only says open or closed', () => {
    expect(entityHeight(st('cover.desk', 'open'), R)).toBeNull();
  });

  it('reads a number in metres, centimetres, millimetres and inches', () => {
    expect(entityHeight(st('number.desk', '1.1', { unit_of_measurement: 'm' }), R)).toBe(1.1);
    expect(entityHeight(st('number.desk', '110', { unit_of_measurement: 'cm' }), R)).toBe(1.1);
    expect(entityHeight(st('sensor.desk', '1100', { unit_of_measurement: 'mm' }), R)).toBe(1.1);
    expect(entityHeight(st('number.desk', '43.3', { unit_of_measurement: 'in' }), R)).toBeCloseTo(
      1.1,
      2,
    );
  });

  it('guesses the unit from the size of a number that states none', () => {
    expect(entityHeight(st('sensor.desk', '1.05'), R)).toBe(1.05);
    expect(entityHeight(st('sensor.desk', '105'), R)).toBe(1.05);
    expect(entityHeight(st('sensor.desk', '1050'), R)).toBe(1.05);
  });

  it('maps a percentage over the range and clamps a reading outside it', () => {
    expect(entityHeight(st('number.desk', '100', { unit_of_measurement: '%' }), R)).toBe(1.28);
    expect(entityHeight(st('number.desk', '2.5', { unit_of_measurement: 'm' }), R)).toBe(1.28);
  });

  it('is null while the entity is missing, unavailable or not a number', () => {
    expect(entityHeight(undefined, R)).toBeNull();
    expect(entityHeight(st('sensor.desk', 'unavailable'), R)).toBeNull();
    expect(entityHeight(st('sensor.desk', 'unknown'), R)).toBeNull();
    expect(entityHeight(st('sensor.desk', 'tall'), R)).toBeNull();
  });
});

describe('deskServiceCall', () => {
  it('asks a cover for a position', () => {
    expect(deskServiceCall('cover.desk', undefined, R, 0.95)).toEqual({
      domain: 'cover',
      service: 'set_cover_position',
      entity_id: 'cover.desk',
      data: { position: 50 },
    });
  });

  it('asks a number for a value in its own unit', () => {
    const cm = st('number.desk', '72', { unit_of_measurement: 'cm' });
    expect(deskServiceCall('number.desk', cm, R, 1.1)?.data).toEqual({ value: 110 });
    const mm = st('number.desk', '720', { unit_of_measurement: 'mm' });
    expect(deskServiceCall('number.desk', mm, R, 1.1)?.data).toEqual({ value: 1100 });
    const m = st('input_number.desk', '0.72', { unit_of_measurement: 'm' });
    expect(deskServiceCall('input_number.desk', m, R, 1.1)).toMatchObject({
      domain: 'input_number',
      service: 'set_value',
      data: { value: 1.1 },
    });
    const pct = st('number.desk', '10', { unit_of_measurement: '%' });
    expect(deskServiceCall('number.desk', pct, R, 0.95)?.data).toEqual({ value: 50 });
  });

  it('keeps the request inside the desk range', () => {
    expect(deskServiceCall('cover.desk', undefined, R, 9)?.data).toEqual({ position: 100 });
  });

  it('sends nothing to a sensor, an unknown domain or a number that is not there', () => {
    expect(deskServiceCall('sensor.desk', st('sensor.desk', '1.1'), R, 1)).toBeNull();
    expect(deskServiceCall('light.desk', undefined, R, 1)).toBeNull();
    expect(deskServiceCall('number.desk', undefined, R, 1)).toBeNull();
    expect(deskServiceCall('number.desk', st('number.desk', 'unavailable'), R, 1)).toBeNull();
  });

  it('knows which entities can be told to move', () => {
    expect(isDeskControllable('cover.desk')).toBe(true);
    expect(isDeskControllable('number.desk')).toBe(true);
    expect(isDeskControllable('sensor.desk')).toBe(false);
    expect(isDeskControllable(undefined)).toBe(false);
  });
});
