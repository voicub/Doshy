import { describe, expect, it } from 'vitest';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import {
  TOGGLEABLE,
  domainOf,
  isActive,
  isOpenState,
} from '@/features/devices/domain/ha-state.model';

describe('domainOf', () => {
  it('is the part before the first dot', () => {
    expect(domainOf('light.kitchen')).toBe('light');
    expect(domainOf('sensor.a.b')).toBe('sensor');
    expect(domainOf('nodot')).toBe('nodot');
  });
});

describe('isActive', () => {
  it('is true for a toggleable appliance in a running state', () => {
    for (const [id, st] of [
      ['light.a', 'on'],
      ['media_player.tv', 'playing'],
      ['climate.hall', 'heat'],
      ['cover.door', 'open'],
      ['vacuum.rob', 'cleaning'],
      ['media_player.tv', 'buffering'],
    ]) {
      expect(isActive(makeHaState(id, st))).toBe(true);
    }
  });

  it('is false for an idle appliance, a missing entity and a domain that is not toggleable', () => {
    expect(isActive(makeHaState('light.a', 'off'))).toBe(false);
    expect(isActive(undefined)).toBe(false);
    expect(isActive(makeHaState('binary_sensor.door', 'on'))).toBe(false);
    expect(isActive(makeHaState('sensor.t', 'open'))).toBe(false);
  });
});

describe('isOpenState', () => {
  it('reads on, open and opening as open, from a state object or a raw string', () => {
    for (const s of ['on', 'open', 'opening']) {
      expect(isOpenState(s)).toBe(true);
      expect(isOpenState(makeHaState('binary_sensor.d', s))).toBe(true);
    }
  });

  it('reads anything else, and nothing, as closed', () => {
    for (const s of ['off', 'closed', 'closing', 'unavailable', '']) {
      expect(isOpenState(s)).toBe(false);
      expect(isOpenState(makeHaState('binary_sensor.d', s))).toBe(false);
    }
    expect(isOpenState(undefined)).toBe(false);
  });
});

describe('TOGGLEABLE', () => {
  it('lists the domains the dashboard can switch', () => {
    expect(TOGGLEABLE).toContain('light');
    expect(TOGGLEABLE).toContain('media_player');
    expect(TOGGLEABLE).not.toContain('sensor');
    expect(new Set(TOGGLEABLE).size).toBe(TOGGLEABLE.length);
  });
});
