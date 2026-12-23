import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { rigGearOf } from '@/features/racks/domain/rack-rig-gear.utils';
import { batteryBars, liveKey, parseLiveKey } from '@/features/racks/domain/rack-rig-live.utils';
import { gearItem, rackItem } from './rack-core.fixture';

const states = (...list: HAState[]): Record<string, HAState> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));
const st = (entity_id: string, state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id,
  state,
  attributes,
});

const rack = rackItem('r');
const nas = gearItem(
  'n',
  'rg_nas_2u_8bay',
  { rack: 'r', u: 2 },
  {
    entity: 'binary_sensor.nas_online',
    entities: ['sensor.nas_traffic', 'sensor.nas_power'],
  },
);
const ups = gearItem(
  'u',
  'rg_ups_2u',
  { rack: 'r', u: 6 },
  {
    entity: 'binary_sensor.ups_online',
    entities: ['sensor.ups_battery_charge'],
  },
);
const gear = rigGearOf([rack, nas, ups], 'r');

const base = states(
  st('binary_sensor.nas_online', 'on'),
  st('sensor.nas_traffic', '300', { unit_of_measurement: 'Mbit/s' }),
  st('sensor.nas_power', '45', { unit_of_measurement: 'W' }),
  st('binary_sensor.ups_online', 'on'),
  st('sensor.ups_battery_charge', '62', { unit_of_measurement: '%' }),
  st('binary_sensor.rack_door', 'on', { device_class: 'door' }),
);

describe('liveKey', () => {
  it('squeezes status, activity step, fan and battery bars of every piece and the two doors into one string', () => {
    const key = liveKey(gear, { front: 'binary_sensor.rack_door' }, base);
    const live = parseLiveKey(key);
    expect(live.gear).toHaveLength(2);
    expect(live.gear[0]).toMatchObject({ status: 'on', fan: true });
    expect(live.gear[0].activity).toBeGreaterThan(0.5); // 300 Mbit/s of 1000 on a log scale
    expect(live.gear[0].bars).toBeUndefined();
    expect(live.gear[1]).toMatchObject({ status: 'on', bars: 3, fan: false });
    expect(live.front).toBe('open');
    expect(live.rear).toBe('unknown');
  });

  it('does not change for a poll that moves nothing the rig draws', () => {
    const key = liveKey(gear, {}, base);
    const polled = {
      ...base,
      'sensor.nas_power': st('sensor.nas_power', '47', { unit_of_measurement: 'W' }),
    };
    const attrs = {
      ...base,
      'binary_sensor.nas_online': st('binary_sensor.nas_online', 'on', { friendly_name: 'NAS' }),
    };
    expect(liveKey(gear, {}, polled)).toBe(key);
    expect(liveKey(gear, {}, attrs)).toBe(key);
  });

  it('changes when a status, a step of activity, a fan, a battery bar or a door does', () => {
    const key = liveKey(gear, { front: 'binary_sensor.rack_door' }, base);
    const off = { ...base, 'binary_sensor.nas_online': st('binary_sensor.nas_online', 'off') };
    expect(liveKey(gear, { front: 'binary_sensor.rack_door' }, off)).not.toBe(key);
    const quiet = {
      ...base,
      'sensor.nas_traffic': st('sensor.nas_traffic', '0', { unit_of_measurement: 'Mbit/s' }),
    };
    expect(liveKey(gear, { front: 'binary_sensor.rack_door' }, quiet)).not.toBe(key);
    const idle = {
      ...base,
      'sensor.nas_power': st('sensor.nas_power', '3', { unit_of_measurement: 'W' }),
    };
    expect(parseLiveKey(liveKey(gear, {}, idle)).gear[0].fan).toBe(false);
    const low = {
      ...base,
      'sensor.ups_battery_charge': st('sensor.ups_battery_charge', '15', {
        unit_of_measurement: '%',
      }),
    };
    expect(parseLiveKey(liveKey(gear, {}, low)).gear[1].bars).toBe(1);
    const shut = {
      ...base,
      'binary_sensor.rack_door': st('binary_sensor.rack_door', 'off', { device_class: 'door' }),
    };
    expect(parseLiveKey(liveKey(gear, { front: 'binary_sensor.rack_door' }, shut)).front).toBe(
      'closed',
    );
  });

  it('reads an unavailable door contact and a missing one as unknown', () => {
    const gone = {
      ...base,
      'binary_sensor.rack_door': st('binary_sensor.rack_door', 'unavailable'),
    };
    expect(parseLiveKey(liveKey(gear, { rear: 'binary_sensor.rack_door' }, gone)).rear).toBe(
      'unknown',
    );
    expect(parseLiveKey(liveKey(gear, { rear: 'binary_sensor.nope' }, base)).rear).toBe('unknown');
  });

  it('reads an empty rack and a malformed key as nothing known', () => {
    expect(parseLiveKey(liveKey([], {}, base))).toEqual({
      gear: [],
      front: 'unknown',
      rear: 'unknown',
    });
    expect(parseLiveKey('???').gear[0].status).toBe('unknown');
    expect(parseLiveKey('').gear).toEqual([]);
  });
});

describe('batteryBars', () => {
  const link = (id: string) => ({ entities: [id] });
  const bat = (n: string) => states(st('sensor.b_battery', n, { unit_of_measurement: '%' }));
  it('maps a percentage to five bars, never zero while there is charge', () => {
    expect(batteryBars(link('sensor.b_battery'), bat('100'))).toBe(5);
    expect(batteryBars(link('sensor.b_battery'), bat('50'))).toBe(3);
    expect(batteryBars(link('sensor.b_battery'), bat('3'))).toBe(1);
    expect(batteryBars(link('sensor.b_battery'), bat('0'))).toBe(0);
  });
  it('ignores a reading that is not a battery percentage', () => {
    expect(batteryBars(link('sensor.b_battery'), bat('unavailable'))).toBeUndefined();
    expect(batteryBars(link('sensor.b_battery'), bat('180'))).toBeUndefined();
    expect(batteryBars({}, bat('50'))).toBeUndefined();
  });
});
