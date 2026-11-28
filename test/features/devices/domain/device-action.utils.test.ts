import { describe, expect, it } from 'vitest';
import {
  DOMAIN_VERBS,
  VERBS,
  actionCall,
  actionOf,
  actionWords,
  domainOf,
  startsSomething,
  type DeviceAction,
} from '@/features/devices/domain/device-action.utils';

describe('domainOf', () => {
  it('is what comes before the dot', () => {
    expect(domainOf('light.kitchen')).toBe('light');
    expect(domainOf('media_player.tv.x')).toBe('media_player');
  });
});

describe('DOMAIN_VERBS', () => {
  it('only offers known verbs', () => {
    for (const verbs of Object.values(DOMAIN_VERBS)) {
      for (const v of verbs) expect(VERBS).toContain(v);
    }
  });

  it('never offers locks, alarms or garage doors', () => {
    expect(Object.keys(DOMAIN_VERBS)).not.toContain('lock');
    expect(Object.keys(DOMAIN_VERBS)).not.toContain('alarm_control_panel');
  });

  it('gives each domain its services', () => {
    expect(DOMAIN_VERBS.light).toEqual(['turn_on', 'turn_off']);
    expect(DOMAIN_VERBS.cover).toEqual(['open', 'close', 'set_position']);
    expect(DOMAIN_VERBS.climate).toEqual(['set_temperature']);
  });
});

describe('actionOf', () => {
  it.each(['turn_on', 'turn_off', 'open', 'close'])('accepts %s without a value', (verb) => {
    expect(actionOf({ verb })).toEqual({ verb });
  });

  it.each(['turn_on', 'turn_off', 'open', 'close'])('rejects %s with a value', (verb) => {
    expect(actionOf({ verb, value: 1 })).toBeNull();
    expect(actionOf({ verb, value: null })).toBeNull();
  });

  it.each(['set_position', 'set_temperature'])('requires a number for %s', (verb) => {
    expect(actionOf({ verb, value: 40 })).toEqual({ verb, value: 40 });
    expect(actionOf({ verb, value: 0 })).toEqual({ verb, value: 0 });
    expect(actionOf({ verb })).toBeNull();
    expect(actionOf({ verb, value: '40' })).toBeNull();
    expect(actionOf({ verb, value: Number.NaN })).toBeNull();
    expect(actionOf({ verb, value: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it('drops unknown fields', () => {
    expect(actionOf({ verb: 'open', extra: true })).toEqual({ verb: 'open' });
  });

  it('rejects garbage', () => {
    for (const raw of [null, undefined, 'open', 3, [], {}, { verb: 'explode' }, { verb: 1 }]) {
      expect(actionOf(raw)).toBeNull();
    }
  });
});

describe('actionCall', () => {
  it.each<[DeviceAction, object]>([
    [{ verb: 'turn_on' }, { domain: 'light', service: 'turn_on', entity_id: 'light.a' }],
    [{ verb: 'turn_off' }, { domain: 'light', service: 'turn_off', entity_id: 'light.a' }],
    [{ verb: 'open' }, { domain: 'light', service: 'open_cover', entity_id: 'light.a' }],
    [{ verb: 'close' }, { domain: 'light', service: 'close_cover', entity_id: 'light.a' }],
    [
      { verb: 'set_position', value: 40 },
      {
        domain: 'light',
        service: 'set_cover_position',
        entity_id: 'light.a',
        data: { position: 40 },
      },
    ],
    [
      { verb: 'set_temperature', value: 19 },
      {
        domain: 'light',
        service: 'set_temperature',
        entity_id: 'light.a',
        data: { temperature: 19 },
      },
    ],
  ])('maps %j', (action, call) => {
    expect(actionCall('light.a', action)).toEqual(call);
  });

  it('takes the domain from the entity', () => {
    expect(actionCall('cover.blind', { verb: 'open' }).domain).toBe('cover');
  });
});

describe('actionWords', () => {
  it.each<[DeviceAction, string]>([
    [{ verb: 'turn_on' }, 'turn Hall on'],
    [{ verb: 'turn_off' }, 'turn Hall off'],
    [{ verb: 'open' }, 'open Hall'],
    [{ verb: 'close' }, 'close Hall'],
    [{ verb: 'set_position', value: 40 }, 'put Hall at 40%'],
    [{ verb: 'set_temperature', value: 19 }, 'set Hall to 19 degrees'],
  ])('says %j', (action, words) => {
    expect(actionWords(action, 'Hall')).toBe(words);
  });
});

describe('startsSomething', () => {
  it.each<[DeviceAction, boolean]>([
    [{ verb: 'turn_on' }, true],
    [{ verb: 'open' }, true],
    [{ verb: 'set_temperature', value: 20 }, true],
    [{ verb: 'turn_off' }, false],
    [{ verb: 'close' }, false],
    [{ verb: 'set_position', value: 0 }, false],
  ])('%j is %s', (action, expected) => {
    expect(startsSomething(action)).toBe(expected);
  });
});
