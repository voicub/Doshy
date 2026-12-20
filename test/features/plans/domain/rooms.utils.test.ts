import { describe, expect, it } from 'vitest';
import { roomLightEntities, roomSummary, lightOf } from '@/features/plans/domain/rooms.utils';
import {
  FAN,
  LIGHT,
  bathPlan,
  bathStates,
  st,
} from '@test/features/devices/domain/bathroom-switches.fixture';
import { makeItem } from '@test/features/plans/domain/plan.fixture';

describe('lights of a room: a fan is not one', () => {
  it('the owner case: the Fan switch drawn as a ceiling light is no light, so the room has no lights', () => {
    const plan = bathPlan();
    const states = bathStates();
    expect(lightOf(plan.items[0], states)).toBeUndefined();
    expect(roomLightEntities(plan, plan.rooms[0], states)).toEqual([]);
    const sum = roomSummary(plan, states, plan.rooms[0]);
    expect(sum.lights).toEqual({ total: 0, on: 0, entities: [] });
    expect(sum.items).toBe(1);
  });

  it('the Light switch on its own ceiling light counts, on or off', () => {
    const plan = bathPlan(true);
    expect(roomSummary(plan, bathStates('on', 'off'), plan.rooms[0]).lights).toEqual({
      total: 1,
      on: 0,
      entities: [LIGHT],
    });
    expect(roomSummary(plan, bathStates('on', 'on'), plan.rooms[0]).lights.on).toBe(1);
  });

  it('keeps what always counted: light.*, and a smart switch that drives a light fixture', () => {
    const plan = bathPlan();
    const relay = makeItem({
      id: 'r',
      kind: 'ceiling_light',
      x: 2,
      y: 1,
      entity: 'switch.hall_relay',
    });
    const lamp = makeItem({ id: 'l', kind: 'floor_lamp', x: 3, y: 1, entity: 'light.hall' });
    const marker = makeItem({ id: 'm', kind: 'ektorp', x: 3, y: 2, entity: 'switch.coffee' });
    const full = { ...plan, items: [...plan.items, relay, lamp, marker] };
    const states = {
      ...bathStates(),
      'switch.hall_relay': st('switch.hall_relay', 'on', 'Hall relay'),
      'light.hall': st('light.hall', 'on', 'Hall'),
      'switch.coffee': st('switch.coffee', 'on', 'Coffee machine'),
    };
    expect(roomLightEntities(full, full.rooms[0], states)).toEqual([
      'switch.hall_relay',
      'light.hall',
    ]);
  });

  it('without states there are no names: a switch on a light fixture still counts (the old rule)', () => {
    const plan = bathPlan();
    expect(roomLightEntities(plan, plan.rooms[0])).toEqual([FAN]);
  });
});
