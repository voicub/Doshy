import { describe, expect, it } from 'vitest';
import {
  CURTAIN_EVENT,
  DEVICE_EVENT,
  curtainTarget,
  deviceTarget,
} from '@/features/devices/domain/service-actions.utils';

const event = (detail: unknown) => new CustomEvent('x', { detail });

describe('event names', () => {
  it('are the ones Scene3D dispatches', () => {
    expect(DEVICE_EVENT).toBe('housey:device');
    expect(CURTAIN_EVENT).toBe('housey:curtain');
  });
});

describe('deviceTarget', () => {
  it('reads entity with its position', () => {
    expect(deviceTarget(event({ entity: 'light.a', x: 10, y: 20 }))).toEqual({
      entity: 'light.a',
      x: 10,
      y: 20,
    });
  });

  it.each(['entity', 'entity_id', 'entityId'])('accepts the %s spelling', (key) => {
    expect(deviceTarget(event({ [key]: 'light.a' }))).toEqual({
      entity: 'light.a',
      x: undefined,
      y: undefined,
    });
  });

  it('prefers entity over the other spellings', () => {
    expect(deviceTarget(event({ entityId: 'b.b', entity_id: 'c.c', entity: 'a.a' }))?.entity).toBe(
      'a.a',
    );
  });

  it('skips a non string spelling and takes the next string one', () => {
    expect(deviceTarget(event({ entity: 5, entity_id: 'light.a' }))?.entity).toBe('light.a');
  });

  it('drops x and y that are not numbers', () => {
    expect(deviceTarget(event({ entity: 'light.a', x: '1', y: null }))).toEqual({
      entity: 'light.a',
      x: undefined,
      y: undefined,
    });
  });

  it('is null without an entity string', () => {
    expect(deviceTarget(event({}))).toBeNull();
    expect(deviceTarget(event({ entity: 1 }))).toBeNull();
    expect(deviceTarget(event({ entity: '' }))).toBeNull();
  });

  it('is null without an object detail', () => {
    expect(deviceTarget(event(null))).toBeNull();
    expect(deviceTarget(event('light.a'))).toBeNull();
    expect(deviceTarget(new CustomEvent('x'))).toBeNull();
  });

  it('is null for an event that is not a CustomEvent', () => {
    expect(deviceTarget(new Event('x'))).toBeNull();
  });
});

describe('curtainTarget', () => {
  it('reads itemId with its position', () => {
    expect(curtainTarget(event({ itemId: 'i1', x: 1, y: 2 }))).toEqual({
      itemId: 'i1',
      x: 1,
      y: 2,
    });
  });

  it('drops x and y that are not numbers', () => {
    expect(curtainTarget(event({ itemId: 'i1', x: '1', y: {} }))).toEqual({
      itemId: 'i1',
      x: undefined,
      y: undefined,
    });
  });

  it('is null without a string itemId', () => {
    expect(curtainTarget(event({ itemId: 3 }))).toBeNull();
    expect(curtainTarget(event({ entity: 'light.a' }))).toBeNull();
  });

  it('is null without an object detail or a CustomEvent', () => {
    expect(curtainTarget(event(undefined))).toBeNull();
    expect(curtainTarget(event(7))).toBeNull();
    expect(curtainTarget(new Event('x'))).toBeNull();
  });
});
