import { describe, expect, it } from 'vitest';
import {
  doorAngle,
  doorHistoryStrip,
  doorLabel,
  doorOpenTooLong,
  doorSince,
  doorStateOf,
  isDoorContact,
  suggestDoorSensor,
  type DoorCandidate,
} from '@/features/racks/domain/rack-door.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { st } from '@test/features/racks/domain/rack-import.fixture';

const NOW = Date.UTC(2026, 0, 2, 12, 0, 0);
const MIN = 60_000;
const HOUR = 60 * MIN;
const START = NOW - 24 * HOUR;

const door = (state: string, minutesAgo?: number): Record<string, HAState> => ({
  'binary_sensor.rack_door': {
    ...st('binary_sensor.rack_door', state, { device_class: 'door' }),
    ...(minutesAgo === undefined
      ? {}
      : { last_changed: new Date(NOW - minutesAgo * MIN).toISOString() }),
  },
});

describe('doorStateOf', () => {
  it.each([
    ['on', 'open'],
    ['open', 'open'],
    ['opening', 'open'],
    ['off', 'closed'],
    ['closed', 'closed'],
    ['unavailable', 'unknown'],
    ['unknown', 'unknown'],
    ['', 'unknown'],
  ])('maps %s to %s', (raw, expected) => {
    expect(doorStateOf('binary_sensor.rack_door', door(raw)).state).toBe(expected);
  });

  it('is unknown for a missing or unlinked entity and carries the time of the last change', () => {
    expect(doorStateOf('binary_sensor.gone', {})).toEqual({ state: 'unknown' });
    expect(doorStateOf(undefined, door('on'))).toEqual({ state: 'unknown' });
    expect(doorStateOf('binary_sensor.rack_door', door('on', 12))).toEqual({
      state: 'open',
      since: NOW - 12 * MIN,
    });
  });
});

describe('doorLabel and doorAngle', () => {
  it('says where the open door comes from', () => {
    expect(doorLabel('open', false)).toBe('Door open (sensor)');
    expect(doorLabel('open', true)).toBe('Door open (sensor)');
    expect(doorLabel(undefined, true)).toBe('Door open (view)');
    expect(doorLabel('closed', true)).toBe('Door open (view)');
    expect(doorLabel('closed', false)).toBe('Door closed');
    expect(doorLabel(undefined, false)).toBe('Door closed');
    expect(doorLabel('unknown', false)).toBe('Door unknown');
  });

  it('lets the sensor decide and the view toggle only preview', () => {
    expect(doorAngle('open', false, 100)).toEqual({ angle: 100, source: 'sensor' });
    expect(doorAngle('closed', false, 100)).toEqual({ angle: 0, source: 'sensor' });
    expect(doorAngle('unknown', false, 100)).toEqual({ angle: 0, source: 'sensor' });
    expect(doorAngle('closed', true, 100)).toEqual({ angle: 100, source: 'view' });
  });

  it('is driven by the view toggle when no sensor is linked', () => {
    expect(doorAngle(undefined, true, 100)).toEqual({ angle: 100, source: 'view' });
    expect(doorAngle(undefined, false, 100)).toEqual({ angle: 0, source: 'none' });
  });

  it('never returns a negative or NaN angle', () => {
    expect(doorAngle('open', false, -5).angle).toBe(0);
    expect(doorAngle('open', false, Number.NaN).angle).toBe(0);
  });
});

describe('doorSince and doorOpenTooLong', () => {
  it('says how long the door has been in its state', () => {
    expect(doorSince('binary_sensor.rack_door', door('on', 12), NOW)).toBe('open for 12 min');
    expect(doorSince('binary_sensor.rack_door', door('off', 185), NOW)).toBe(
      'closed for 3 h 5 min',
    );
    expect(doorSince('binary_sensor.rack_door', door('on', 0.2), NOW)).toBe(
      'open for under a minute',
    );
  });

  it('says nothing when the state or its time is unknown', () => {
    expect(doorSince('binary_sensor.rack_door', door('unavailable', 5), NOW)).toBeUndefined();
    expect(doorSince('binary_sensor.rack_door', door('on'), NOW)).toBeUndefined();
    expect(doorSince(undefined, {}, NOW)).toBeUndefined();
  });

  it('fires only when open for at least the limit', () => {
    expect(doorOpenTooLong('binary_sensor.rack_door', door('on', 10), NOW, 10)).toBe(true);
    expect(doorOpenTooLong('binary_sensor.rack_door', door('on', 9), NOW, 10)).toBe(false);
    expect(doorOpenTooLong('binary_sensor.rack_door', door('off', 999), NOW, 10)).toBe(false);
    expect(doorOpenTooLong('binary_sensor.rack_door', door('unavailable', 999), NOW, 10)).toBe(
      false,
    );
    expect(doorOpenTooLong('binary_sensor.rack_door', door('on'), NOW, 10)).toBe(false);
  });

  it('never fires for a missing or non-positive limit', () => {
    expect(doorOpenTooLong('binary_sensor.rack_door', door('on', 999), NOW, undefined)).toBe(false);
    expect(doorOpenTooLong('binary_sensor.rack_door', door('on', 999), NOW, 0)).toBe(false);
    expect(doorOpenTooLong('binary_sensor.rack_door', door('on', 999), NOW, Number.NaN)).toBe(
      false,
    );
  });
});

describe('doorHistoryStrip', () => {
  const openCells = (cells: { open: boolean }[]) => cells.flatMap((c, i) => (c.open ? [i] : []));

  it('is 48 unknown cells with no samples', () => {
    const strip = doorHistoryStrip([], NOW);
    expect(strip.cells).toHaveLength(48);
    expect(strip.cells.every((c) => c.unknown && !c.open)).toBe(true);
    expect(strip.openMinutes).toBe(0);
  });

  it('starts from the state before the window and marks the cells the door was open in', () => {
    const strip = doorHistoryStrip(
      [
        { t: START - 3 * HOUR, s: 'off' },
        { t: START + HOUR, s: 'on' },
        { t: START + HOUR + 45 * MIN, s: 'off' },
      ],
      NOW,
    );
    expect(openCells(strip.cells)).toEqual([2, 3]);
    expect(strip.openMinutes).toBe(45);
    expect(strip.cells.some((c) => c.unknown)).toBe(false);
  });

  it('keeps the time before the first sample unknown', () => {
    const strip = doorHistoryStrip([{ t: START + 6 * HOUR, s: 'off' }], NOW);
    expect(strip.cells.slice(0, 12).every((c) => c.unknown)).toBe(true);
    expect(strip.cells.slice(12).every((c) => !c.unknown && !c.open)).toBe(true);
  });

  it('marks an unavailable gap unknown', () => {
    const strip = doorHistoryStrip(
      [
        { t: START - HOUR, s: 'off' },
        { t: START + 10 * HOUR, s: 'unavailable' },
        { t: START + 12 * HOUR, s: 'off' },
      ],
      NOW,
    );
    const unknown = strip.cells.flatMap((c, i) => (c.unknown ? [i] : []));
    expect(unknown).toEqual([20, 21, 22, 23]);
    expect(strip.openMinutes).toBe(0);
  });

  it('runs an open door up to now and shows a short blip', () => {
    const open = doorHistoryStrip([{ t: NOW - 45 * MIN, s: 'on' }], NOW);
    expect(openCells(open.cells)).toEqual([46, 47]);
    expect(open.openMinutes).toBe(45);
    const blip = doorHistoryStrip(
      [
        { t: START - HOUR, s: 'off' },
        { t: START + 5 * HOUR, s: 'on' },
        { t: START + 5 * HOUR + 20_000, s: 'off' },
      ],
      NOW,
    );
    expect(openCells(blip.cells)).toEqual([10]);
  });

  it('honours the window and the cell count, and ignores unsorted input and the future', () => {
    const strip = doorHistoryStrip(
      [
        { t: NOW + HOUR, s: 'on' },
        { t: NOW - 30 * MIN, s: 'on' },
        { t: NOW - 3 * HOUR, s: 'off' },
      ],
      NOW,
      6,
      6,
    );
    expect(strip.cells).toHaveLength(6);
    expect(openCells(strip.cells)).toEqual([5]);
    expect(strip.openMinutes).toBe(30);
  });
});

describe('suggestDoorSensor', () => {
  const list: DoorCandidate[] = [
    { entity_id: 'binary_sensor.front_door', name: 'Front door', device_class: 'door' },
    {
      entity_id: 'binary_sensor.server_cabinet_door',
      name: 'Server cabinet door',
      device_class: 'door',
    },
    { entity_id: 'binary_sensor.rack_door_contact', name: 'Rack door', device_class: 'opening' },
    { entity_id: 'binary_sensor.rack_motion', name: 'Rack motion', device_class: 'motion' },
    { entity_id: 'light.rack_led', name: 'Rack door light' },
    { entity_id: 'cover.rack_door', name: 'Rack door cover' },
  ];

  it('offers the best sensor that names the rack door', () => {
    expect(suggestDoorSensor({ name: 'Rack A', area: 'Homelab' }, list)?.entity_id).toBe(
      'binary_sensor.rack_door_contact',
    );
  });

  it('never offers a door that says nothing of the rack', () => {
    expect(suggestDoorSensor({ name: 'Rack A' }, [list[0]])).toBeNull();
    expect(suggestDoorSensor({ name: 'Rack A' }, [])).toBeNull();
  });

  it('ignores sensors that are not an opening or a cover', () => {
    expect(suggestDoorSensor({ name: 'Rack A' }, [list[3], list[4]])).toBeNull();
  });

  it('accepts the area and the rack label', () => {
    const byArea = suggestDoorSensor({ name: 'Mine', area: 'Homelab' }, [
      { entity_id: 'binary_sensor.door_2', name: 'Door', area: 'Homelab', device_class: 'door' },
    ]);
    expect(byArea?.entity_id).toBe('binary_sensor.door_2');
    const byLabel = suggestDoorSensor({ name: 'Core stack' }, [
      {
        entity_id: 'binary_sensor.core_stack_lid',
        name: 'Core stack lid',
        device_class: 'opening',
      },
    ]);
    expect(byLabel?.entity_id).toBe('binary_sensor.core_stack_lid');
  });

  it('breaks a tie by entity id', () => {
    const a = { name: 'Rack door', device_class: 'door' };
    expect(
      suggestDoorSensor({ name: 'X' }, [
        { entity_id: 'binary_sensor.b_rack_door', ...a },
        { entity_id: 'binary_sensor.a_rack_door', ...a },
      ])?.entity_id,
    ).toBe('binary_sensor.a_rack_door');
  });
});

describe('isDoorContact', () => {
  it.each([
    ['binary_sensor.a', 'door', true],
    ['binary_sensor.a', 'window', true],
    ['binary_sensor.a', 'opening', true],
    ['binary_sensor.a', 'garage_door', true],
    ['binary_sensor.a', 'motion', false],
    ['binary_sensor.a', undefined, false],
    ['cover.garage', 'garage', false],
    ['cover.a', 'door', false],
  ])('%s with class %s is %s', (id, deviceClass, expected) => {
    expect(isDoorContact(st(id, 'off', deviceClass ? { device_class: deviceClass } : {}))).toBe(
      expected,
    );
  });
});
