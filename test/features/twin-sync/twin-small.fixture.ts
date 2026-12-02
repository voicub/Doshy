// A two room flat for the exact-answer tests of the diff: the kitchen and the bedroom are linked to their areas, the study is linked to nothing.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan, Room } from '@/features/plans/domain/plan.model';
import type { HaRegEntity, HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { state } from './twin-house.fixture';

export const room = (over: Partial<Room> & Pick<Room, 'id' | 'name'>): Room => ({
  x: 0,
  y: 0,
  w: 4,
  h: 3,
  color: '#c8a27a',
  floor: 'wood',
  ...over,
});

export const item = (over: Partial<Item> & Pick<Item, 'id' | 'kind'>): Item => ({
  x: 1,
  y: 1,
  rot: 0,
  w: 0.4,
  d: 0.4,
  h: 2.6,
  ...over,
});

export const reg = (id: string, over: Partial<HaRegEntity> = {}): HaRegEntity => ({
  id,
  deviceId: null,
  areaId: null,
  disabled: false,
  hidden: false,
  category: null,
  ...over,
});

export type Flat = { plan: Plan; states: Record<string, HAState>; registry: HaRegistry };

export function makeFlat(): Flat {
  const states: Record<string, HAState> = {};
  const add = (s: HAState) => (states[s.entity_id] = s);
  add(state('light.kitchen_ceiling', 'on'));
  add(state('light.bedroom_lamp', 'off'));
  add(
    state('sensor.kitchen_temperature', '21', {
      device_class: 'temperature',
      unit_of_measurement: 'C',
    }),
  );
  add(state('binary_sensor.kitchen_window', 'off', { device_class: 'window' }));
  add(state('media_player.bedroom_tv', 'off', { device_class: 'tv' }));
  add(state('light.bath_mirror', 'off'));
  add(
    state('sensor.bath_temperature', '24', {
      device_class: 'temperature',
      unit_of_measurement: 'C',
    }),
  );
  const registry: HaRegistry = {
    source: 'websocket',
    floors: [],
    areas: [
      { id: 'kitchen', name: 'Kitchen', floorId: null },
      { id: 'bedroom', name: 'Bedroom', floorId: null },
      { id: 'bathroom', name: 'Bathroom', floorId: null },
      { id: 'study_area', name: 'Study', floorId: null },
    ],
    devices: [],
    entities: [
      reg('light.kitchen_ceiling', { areaId: 'kitchen' }),
      reg('light.bedroom_lamp', { areaId: 'bedroom' }),
      reg('sensor.kitchen_temperature', { areaId: 'kitchen' }),
      reg('binary_sensor.kitchen_window', { areaId: 'kitchen' }),
      reg('media_player.bedroom_tv', { areaId: 'bedroom' }),
      reg('light.bath_mirror', { areaId: 'bathroom' }),
      reg('sensor.bath_temperature', { areaId: 'bathroom' }),
    ],
  };
  const plan: Plan = {
    walls: [{ id: 'w1', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, style: 'plaster' }],
    openings: [
      { id: 'o1', wallId: 'w1', t: 0.5, width: 1.2, type: 'window', sill: 0.9, height: 1.2 },
    ],
    rooms: [
      room({ id: 'kitchen', name: 'Kitchen', x: 0, y: 0, w: 5, h: 4, areas: ['kitchen'] }),
      room({ id: 'bedroom', name: 'Bedroom', x: 6, y: 0, w: 4, h: 4, areas: ['bedroom'] }),
      room({ id: 'study', name: 'Study', x: 0, y: 5, w: 3, h: 3 }),
    ],
    items: [
      item({ id: 'lamp', kind: 'ceiling_light', x: 2.5, y: 2, entity: 'light.kitchen_ceiling' }),
      item({ id: 'bedlamp', kind: 'floor_lamp', x: 7, y: 1, entity: 'light.bedroom_lamp' }),
      item({ id: 'tv', kind: 'ap_tv_55_wall', x: 8, y: 0.1, entity: 'media_player.bedroom_tv' }),
    ],
  };
  return { plan, states, registry };
}
