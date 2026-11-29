import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  OFFLINE_AFTER_MS,
  deriveAutoItems,
  placer,
} from '@/features/maintenance/domain/maintenance-auto.utils';
import {
  HOUR_MS,
  NOW,
  battery,
  makeItem,
  makePlan,
  makeState,
  statesOf,
} from './maintenance.fixture';

const derive = (states: Record<string, HAState>, plan = makePlan(), batteryBelow?: number) =>
  deriveAutoItems({ plan, states, now: NOW, batteryBelow });
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('batteries', () => {
  it('draws the lines at the threshold and ten points above it', () => {
    const items = derive(
      statesOf([
        battery('sensor.at_battery', '20'),
        battery('sensor.soon_battery', '30'),
        battery('sensor.ok_battery', '31'),
      ]),
    );
    expect(items.map((i) => [i.entity, i.status])).toEqual([
      ['sensor.at_battery', 'due'],
      ['sensor.soon_battery', 'soon'],
      ['sensor.ok_battery', 'ok'],
    ]);
  });

  it('rounds the percentage in the words and keeps the exact one to sort by', () => {
    const [item] = derive(statesOf([battery('sensor.a_battery', '12.6')]));
    expect(item).toMatchObject({ text: 'Battery 13%', level: 12.6 });
  });

  it('reads a binary battery: on is low, off is fine, anything else is skipped', () => {
    const items = derive(
      statesOf([
        makeState('binary_sensor.lock_battery', 'on', {
          device_class: 'battery',
          friendly_name: 'Lock battery',
        }),
        makeState('binary_sensor.door_battery', 'off', {
          device_class: 'battery',
          friendly_name: 'Door battery',
        }),
        makeState('binary_sensor.gone_battery', 'unavailable', { device_class: 'battery' }),
      ]),
    );
    expect(items.map((i) => [i.name, i.status, i.text])).toEqual([
      ['Lock', 'due', 'Battery is low'],
      ['Door', 'ok', 'Battery is fine'],
    ]);
  });

  it('skips readings outside 0..100, other domains, other device classes and unreadable text', () => {
    const items = derive(
      statesOf([
        battery('sensor.neg_battery', '-1'),
        battery('sensor.big_battery', '101'),
        battery('sensor.text_battery', 'full'),
        battery('sensor.blank_battery', '  '),
        battery('number.other_battery', '10'),
        makeState('sensor.humidity', '10', { device_class: 'humidity' }),
      ]),
    );
    expect(items).toEqual([]);
  });

  it('keeps 0 and 100, the ends of the range', () => {
    const items = derive(
      statesOf([battery('sensor.empty_battery', '0'), battery('sensor.full_battery', '100')]),
    );
    expect(items.map((i) => i.status)).toEqual(['due', 'ok']);
  });

  it('strips "battery" and "battery level" off the friendly name, and falls back to the entity id', () => {
    const items = derive(
      statesOf([
        battery('sensor.a_battery', '5', { friendly_name: 'Garage door Battery level' }),
        battery('sensor.b_battery', '5', { friendly_name: 'Battery' }),
        battery('sensor.c_battery', '5'),
      ]),
    );
    expect(items.map((i) => i.name)).toEqual(['Garage door', 'Battery', 'sensor.c_battery']);
  });

  it('leaves out personal devices by their name or their companion app pair', () => {
    const items = derive(
      statesOf([
        battery('sensor.wall_battery', '5', { friendly_name: "Anna's iPhone battery" }),
        battery('sensor.macbook_battery', '5'),
        battery('sensor.ana_battery_level', '5'),
        makeState('sensor.ana_battery_state', 'charging'),
        battery('sensor.hall_battery_level', '5'),
      ]),
    );
    expect(items.map((i) => i.entity)).toEqual(['sensor.hall_battery_level']);
  });

  it('follows the threshold the owner set', () => {
    const states = statesOf([battery('sensor.a_battery', '45')]);
    expect(derive(states)[0].status).toBe('ok');
    expect(derive(states, makePlan(), 45)[0].status).toBe('due');
    expect(derive(states, makePlan(), 35)[0].status).toBe('soon');
  });
});

describe('filters and other consumables', () => {
  const sensor = (id: string, value: string, unit?: string) =>
    makeState(`sensor.${id}`, value, unit === undefined ? {} : { unit_of_measurement: unit });

  it('converts minutes and seconds to hours, and counts days as they are', () => {
    const items = derive(
      statesOf([
        sensor('a_filter_left', '600', 'min'),
        sensor('b_filter_left', '36000', 's'),
        sensor('c_filter_left', '1', 'day'),
        sensor('d_filter_left', '2', 'hrs'),
      ]),
    );
    expect(items.map((i) => [i.text, i.status])).toEqual([
      ['10 hours left', 'due'],
      ['10 hours left', 'due'],
      ['1 day left', 'due'],
      ['2 hours left', 'due'],
    ]);
  });

  it('takes a number with no unit as a percentage, and refuses one outside 0..100', () => {
    const items = derive(
      statesOf([
        sensor('a_filter_life', '50'),
        sensor('b_filter_life', '120'),
        sensor('c_filter_life', '-5', '%'),
      ]),
    );
    expect(items.map((i) => [i.entity, i.status, i.text])).toEqual([
      ['sensor.a_filter_life', 'ok', '50% left'],
    ]);
  });

  it('draws the lines of each unit: percent 10 and 20, hours 20 and 50, days 3 and 14', () => {
    const status = (value: string, unit: string) =>
      derive(statesOf([sensor('x_filter_left', value, unit)]))[0].status;
    expect([status('10', '%'), status('20', '%'), status('21', '%')]).toEqual([
      'due',
      'soon',
      'ok',
    ]);
    expect([status('20', 'h'), status('50', 'h'), status('51', 'h')]).toEqual([
      'due',
      'soon',
      'ok',
    ]);
    expect([status('3', 'd'), status('14', 'd'), status('15', 'd')]).toEqual(['due', 'soon', 'ok']);
  });

  it('sorts by a comparable level: the percentage, a third of the hours, eight times the days', () => {
    const items = derive(
      statesOf([
        sensor('a_filter_life', '8', '%'),
        sensor('b_filter_left', '30', 'h'),
        sensor('c_filter_left', '2', 'd'),
      ]),
    );
    expect(items.map((i) => i.level)).toEqual([8, 10, 16]);
  });

  it('ignores anything that is not a consumable reading, a battery named like one, or a filter without a life word', () => {
    const items = derive(
      statesOf([
        sensor('filter_battery_left', '5', '%'),
        sensor('filter_pressure', '5', '%'),
        sensor('living_room_left', '5', '%'),
        sensor('a_filter_left', 'unknown', '%'),
        makeState('number.a_filter_left', '5'),
      ]),
    );
    expect(items).toEqual([]);
  });

  it('reads the life attributes of fans, vacuums and the like, not of other domains', () => {
    const items = derive(
      statesOf([
        makeState('vacuum.robo', 'docked', {
          main_brush_left: 5,
          side_brush_life: 80,
          hepa_filter_remaining: 'n/a',
        }),
        makeState('sensor.fakes', '1', { filter_life: 1 }),
        makeState('humidifier.h', 'on', {
          friendly_name: 'Bedroom humidifier',
          filter_life: Number.NaN,
        }),
      ]),
    );
    expect(items.map((i) => [i.id, i.name, i.status])).toEqual([
      ['auto:filter:vacuum.robo:main_brush_left', 'vacuum.robo: main brush', 'due'],
      ['auto:filter:vacuum.robo:side_brush_life', 'vacuum.robo: side brush', 'ok'],
    ]);
  });
});

describe('offline devices', () => {
  const linked = makePlan({ items: [makeItem({ id: 'i1', entity: 'light.kitchen' })] });

  it('lists a device unavailable for exactly a day, and not one minute short', () => {
    const at = (ms: number) =>
      derive(statesOf([makeState('light.kitchen', 'unavailable', {}, ago(ms))]), linked);
    expect(at(OFFLINE_AFTER_MS)[0]).toMatchObject({
      text: 'Offline for 1 day',
      status: 'due',
      level: -1,
    });
    expect(at(OFFLINE_AFTER_MS - 60_000)).toEqual([]);
  });

  it('counts whole days and treats unknown like unavailable', () => {
    const [item] = derive(
      statesOf([makeState('light.kitchen', 'unknown', {}, ago(50 * HOUR_MS))]),
      linked,
    );
    expect(item).toMatchObject({ text: 'Offline for 2 days', level: -2, kind: 'offline' });
  });

  it('skips a device with no readable time, or that the plan does not link', () => {
    expect(
      derive(statesOf([makeState('light.kitchen', 'unavailable', {}, 'yesterday')]), linked),
    ).toEqual([]);
    expect(derive(statesOf([makeState('light.kitchen', 'unavailable')]), linked)).toEqual([]);
    expect(
      derive(
        statesOf([makeState('light.stranger', 'unavailable', {}, ago(9 * 24 * HOUR_MS))]),
        linked,
      ),
    ).toEqual([]);
    expect(derive({}, linked)).toEqual([]);
  });

  it('watches the entities of doors and windows, rooms and furniture, once each', () => {
    const base = makePlan();
    const plan = makePlan({
      items: [makeItem({ id: 'i1', entity: 'light.a' }), makeItem({ id: 'i2', entity: 'light.a' })],
      rooms: [
        { ...base.rooms[0], tempEntity: 'sensor.t', presenceEntities: ['binary_sensor.p'] },
        base.rooms[1],
      ],
    });
    const old = ago(3 * 24 * HOUR_MS);
    const items = derive(
      statesOf([
        makeState('light.a', 'unavailable', {}, old),
        makeState('sensor.t', 'unavailable', {}, old),
        makeState('binary_sensor.p', 'unavailable', {}, old),
      ]),
      plan,
    );
    expect(items.map((i) => i.entity).sort()).toEqual(['binary_sensor.p', 'light.a', 'sensor.t']);
  });
});

describe('washers and updates', () => {
  const washer = (cycles: string, due: 'on' | 'off') => [
    makeState('sensor.washer_state', 'idle'),
    makeState('sensor.washer_progress', '0'),
    makeState('binary_sensor.washer_running', 'off'),
    makeState('sensor.washer_cycle_count', cycles),
    makeState('binary_sensor.washer_maintenance_due', due),
  ];

  it('says a washer is fine, with its cycles, when no service is asked for', () => {
    const wash = derive(statesOf(washer('1', 'off'))).find((i) => i.kind === 'wash');
    expect(wash).toMatchObject({ status: 'ok', text: '1 cycle' });
  });

  it('says a washer needs service, with its cycles', () => {
    const wash = derive(statesOf(washer('112', 'on'))).find((i) => i.kind === 'wash');
    expect(wash).toMatchObject({ status: 'due', text: 'Maintenance due, 112 cycles so far' });
    expect(wash?.id.startsWith('auto:wash:')).toBe(true);
  });

  it('lists each pending update as soon, by the entity that has it', () => {
    const items = derive(
      statesOf([
        makeState('update.core', 'on', {
          title: 'Core',
          installed_version: '1',
          latest_version: '2',
        }),
        makeState('update.done', 'off', {
          title: 'Done',
          installed_version: '2',
          latest_version: '2',
        }),
      ]),
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'update', status: 'soon', entity: 'update.core' });
    expect(items[0].id).toMatch(/^auto:update:/);
    expect(items[0].text).toMatch(/^Update available: /);
  });
});

describe('deriveAutoItems', () => {
  it('lists at most 300 items', () => {
    const many = Array.from({ length: 320 }, (_, i) => battery(`sensor.b${i}_battery`, '5'));
    expect(derive(statesOf(many))).toHaveLength(300);
  });

  it('keeps ids unique and stable: kind, then the entity', () => {
    const states = statesOf([
      battery('sensor.a_battery', '5'),
      makeState('sensor.f_filter_life', '5', { unit_of_measurement: '%' }),
    ]);
    const ids = derive(states).map((i) => i.id);
    expect(ids).toEqual(['auto:battery:sensor.a_battery', 'auto:filter:sensor.f_filter_life']);
  });
});

describe('placer', () => {
  it('puts furniture in the room under it and the host of an alcove, and a linked plug on the furniture', () => {
    const base = makePlan();
    const plan = makePlan({
      rooms: [
        ...base.rooms,
        {
          id: 'nook',
          parent: 'kit',
          name: 'Nook',
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          color: '#fff',
          floor: 'wood',
        },
      ],
      items: [
        makeItem({
          id: 'k',
          x: 0.5,
          y: 0.5,
          entity: 'light.k',
          params: { plugEntity: 'switch.plug' },
        }),
      ],
    });
    const where = placer(plan);
    expect(where(['light.k'])).toEqual({ roomId: 'kit', roomName: 'Kitchen', itemId: 'k' });
    expect(where(['switch.plug'])).toEqual({ roomId: 'kit', roomName: 'Kitchen', itemId: 'k' });
  });

  it('puts the sensors of a room in that room', () => {
    const base = makePlan();
    const plan = makePlan({
      rooms: [
        { ...base.rooms[0], humidityEntity: 'sensor.h', powerEntities: ['sensor.w'] },
        base.rooms[1],
      ],
    });
    expect(placer(plan)(['sensor.h'])).toMatchObject({ roomId: 'kit', roomName: 'Kitchen' });
    expect(placer(plan)(['sensor.w'])).toMatchObject({ roomId: 'kit' });
  });

  it('lets the first entity that is on the plan win, then falls back to a room with the entity area', () => {
    const base = makePlan();
    const plan = makePlan({
      rooms: [base.rooms[0], { ...base.rooms[1], areas: ['hall_area'] }],
      items: [makeItem({ id: 'k', x: 1, y: 1, entity: 'light.k' })],
    });
    const where = placer(plan, { 'sensor.a': 'hall_area', 'sensor.none': null });
    expect(where(['sensor.a', 'light.k'])).toMatchObject({ itemId: 'k' });
    expect(where(['sensor.a'])).toEqual({ roomId: 'hall', roomName: 'Hall' });
    expect(where(['sensor.none'])).toEqual({});
    expect(where(['sensor.unknown'])).toEqual({});
    expect(where([])).toEqual({});
  });
});
