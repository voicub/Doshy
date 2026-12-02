import { describe, expect, it } from 'vitest';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import {
  houseEventEntities,
  isEventEntity,
  roomEventEntities,
  scopeEntities,
} from '@/features/time-machine/domain/event-scope.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

const room = (id: string, x: number, over: Partial<Room> = {}): Room => ({
  id,
  name: id,
  x,
  y: 0,
  w: 4,
  h: 4,
  color: '#ccc',
  floor: 'wood',
  ...over,
});

const PLAN: Plan = makePlan({
  rooms: [
    room('kitchen', 0, { presenceEntities: ['binary_sensor.kitchen_motion'] }),
    room('hall', 5, { areas: ['hall'] }),
  ],
  items: [
    makeItem({ id: 'a', x: 1, y: 1, entity: 'light.kitchen' }),
    makeItem({ id: 'b', x: 6, y: 1, entity: 'light.hall' }),
    makeItem({ id: 'c', x: 2, y: 2, entity: 'sensor.kitchen_temp' }),
    makeItem({ id: 'd', x: 1, y: 3 }),
  ],
  walls: [{ id: 'w1', a: { x: 4, y: 1 }, b: { x: 4, y: 3 }, thickness: 0.2, height: 2.6 } as never],
  openings: [
    {
      id: 'o1',
      wallId: 'w1',
      t: 0.5,
      kind: 'door',
      width: 0.9,
      height: 2.1,
      sill: 0,
      entity: 'binary_sensor.hall_door',
    } as never,
  ],
});

describe('event scope', () => {
  it('recognises the domains whose changes are events, not readings', () => {
    expect(isEventEntity('binary_sensor.door')).toBe(true);
    expect(isEventEntity('sensor.temperature')).toBe(false);
    expect(isEventEntity('nonsense')).toBe(false);
  });

  it('a room has the devices standing in it, its presence sensors and the door in its wall', () => {
    expect(roomEventEntities(PLAN, 'kitchen').sort()).toEqual([
      'binary_sensor.hall_door',
      'binary_sensor.kitchen_motion',
      'light.kitchen',
    ]);
  });

  it('a room also has the entities of its Home Assistant areas', () => {
    const ids = roomEventEntities(PLAN, 'hall', {
      'switch.hall_fan': 'hall',
      'switch.other': 'garage',
      'light.hall': 'hall',
    });
    expect(ids.sort()).toEqual(['light.hall', 'switch.hall_fan']);
  });

  it('an unknown room has nothing, the house has every linked event entity once', () => {
    expect(roomEventEntities(PLAN, 'nope')).toEqual([]);
    expect(houseEventEntities(PLAN).sort()).toEqual([
      'binary_sensor.hall_door',
      'binary_sensor.kitchen_motion',
      'light.hall',
      'light.kitchen',
    ]);
  });

  it('a device scope is that device, if it is an event device', () => {
    expect(scopeEntities(PLAN, { kind: 'entity', entity: 'light.kitchen' })).toEqual([
      'light.kitchen',
    ]);
    expect(scopeEntities(PLAN, { kind: 'entity', entity: 'sensor.x' })).toEqual([]);
    expect(scopeEntities(PLAN, { kind: 'house' })).toHaveLength(4);
  });
});
