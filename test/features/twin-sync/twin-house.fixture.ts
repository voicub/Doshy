// A realistic house for the twin tests: three floors, 25 areas and about 300 entities, built the way Home Assistant builds them (a device per sensor, several entities per
// device, battery readings as diagnostics, one area per device). Deterministic.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type {
  HaDevice,
  HaRegEntity,
  HaRegistry,
} from '@/features/twin-sync/domain/twin-registry.model';
import type { Plan } from '@/features/plans/domain/plan.model';

export const NOW = Date.parse('2026-12-01T12:00:00Z');
const MIN = 60_000;
export const ago = (minutes: number): string => new Date(NOW - minutes * MIN).toISOString();

export type House = {
  states: Record<string, HAState>;
  registry: HaRegistry;
  /** Area ids by floor id. */
  floors: Record<string, string[]>;
};

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '_');

export const FLOORS: { id: string; name: string; level: number; areas: string[] }[] = [
  {
    id: 'basement',
    name: 'Basement',
    level: -1,
    areas: ['Laundry', 'Gym', 'Storage', 'Boiler room', 'Garage'],
  },
  {
    id: 'ground_floor',
    name: 'Ground floor',
    level: 0,
    areas: [
      'Entrance',
      'Living room',
      'Kitchen',
      'Dining room',
      'Office',
      'Guest toilet',
      'Hallway',
      'Garden room',
      'Pantry',
    ],
  },
  {
    id: 'first_floor',
    name: 'First floor',
    level: 1,
    areas: [
      'Master bedroom',
      'Bathroom',
      'Kids room',
      'Nursery',
      'Guest room',
      'Landing',
      'Dressing room',
      'Balcony',
      'Home cinema',
      'Hobby room',
    ],
  },
];

export function state(
  entity: string,
  value: string,
  attrs: HAState['attributes'] = {},
  minutesAgo = 5,
): HAState {
  return {
    entity_id: entity,
    state: value,
    attributes: { friendly_name: entity.split('.')[1].replace(/_/g, ' '), ...attrs },
    last_changed: ago(minutesAgo),
    last_updated: ago(minutesAgo),
    last_reported: ago(minutesAgo),
  };
}

export function makeHouse(): House {
  const states: Record<string, HAState> = {};
  const devices: HaDevice[] = [];
  const entities: HaRegEntity[] = [];
  const floorAreas: Record<string, string[]> = {};
  const areas: HaRegistry['areas'] = [];

  const device = (areaId: string, key: string, name: string): string => {
    const id = `dev_${areaId}_${key}`;
    devices.push({ id, name, areaId, manufacturer: 'Acme', model: key, disabled: false });
    return id;
  };
  const entity = (
    deviceId: string | null,
    id: string,
    value: string,
    attrs: HAState['attributes'] = {},
    extra: Partial<HaRegEntity> = {},
  ): void => {
    states[id] = state(id, value, attrs);
    entities.push({
      id,
      deviceId,
      areaId: null,
      disabled: false,
      hidden: false,
      category: null,
      ...extra,
    });
  };

  FLOORS.forEach((floor, fi) => {
    floorAreas[floor.id] = [];
    floor.areas.forEach((name, ai) => {
      const area = slug(name);
      areas.push({ id: area, name, floorId: floor.id });
      floorAreas[floor.id].push(area);
      const n = fi * 10 + ai;
      const lamp = device(area, 'lamp', `${name} lamp`);
      entity(lamp, `light.${area}_ceiling`, n % 3 ? 'on' : 'off', { brightness: 180 });
      if (n % 4 === 0) entity(lamp, `light.${area}_spots`, 'off');
      const climate = device(area, 'tag', `${name} sensor`);
      entity(climate, `sensor.${area}_temperature`, '21.4', {
        device_class: 'temperature',
        unit_of_measurement: 'C',
      });
      entity(climate, `sensor.${area}_humidity`, '48', {
        device_class: 'humidity',
        unit_of_measurement: '%',
      });
      entity(
        climate,
        `sensor.${area}_battery`,
        String(60 + (n % 35)),
        { device_class: 'battery', unit_of_measurement: '%' },
        { category: 'diagnostic' },
      );
      const pir = device(area, 'pir', `${name} motion`);
      entity(pir, `binary_sensor.${area}_motion`, 'off', { device_class: 'motion' });
      entity(
        pir,
        `sensor.${area}_pir_battery`,
        '88',
        { device_class: 'battery', unit_of_measurement: '%' },
        { category: 'diagnostic' },
      );
      if (n % 2 === 0) {
        const win = device(area, 'win', `${name} window`);
        entity(win, `binary_sensor.${area}_window`, 'off', { device_class: 'window' });
      }
      if (n % 3 === 0)
        entity(device(area, 'thermo', `${name} thermostat`), `climate.${area}`, 'heat', {
          current_temperature: 21,
        });
      if (n % 5 === 0)
        entity(device(area, 'tv', `${name} TV`), `media_player.${area}_tv`, 'off', {
          device_class: 'tv',
        });
      if (n % 4 === 1) {
        const plug = device(area, 'plug', `${name} plug`);
        entity(plug, `switch.${area}_plug`, 'on', { device_class: 'outlet' });
        entity(plug, `sensor.${area}_plug_power`, '12', {
          device_class: 'power',
          unit_of_measurement: 'W',
        });
        entity(plug, `sensor.${area}_plug_energy`, '3.2', {
          device_class: 'energy',
          unit_of_measurement: 'kWh',
        });
        entity(plug, `update.${area}_plug_firmware`, 'off', {}, { category: 'diagnostic' });
      }
      if (n % 6 === 2)
        entity(device(area, 'blind', `${name} blind`), `cover.${area}_blind`, 'open', {
          device_class: 'blind',
        });
      // Helpers and the like, which a plan never shows.
      const lux = device(area, 'lux', `${name} light level`);
      entity(lux, `sensor.${area}_illuminance`, '120', {
        device_class: 'illuminance',
        unit_of_measurement: 'lx',
      });
      entity(
        lux,
        `sensor.${area}_lux_battery`,
        '77',
        { device_class: 'battery', unit_of_measurement: '%' },
        { category: 'diagnostic' },
      );
      if (n % 3 === 1)
        entity(device(area, 'co2', `${name} air`), `sensor.${area}_co2`, '640', {
          device_class: 'co2',
          unit_of_measurement: 'ppm',
        });
      if (n % 5 === 3) entity(null, `input_boolean.${area}_guest_mode`, 'off');
      entity(null, `sensor.${area}_last_motion_helper`, 'unknown');
    });
  });
  // An area on no floor (the garden), with a lamp and a motion light.
  areas.push({ id: 'garden', name: 'Garden', floorId: null });
  const gl = device('garden', 'lamp', 'Garden lamp');
  entity(gl, 'light.garden_path', 'off');
  entity(
    gl,
    'sensor.garden_battery',
    '55',
    { device_class: 'battery', unit_of_measurement: '%' },
    { category: 'diagnostic' },
  );
  entity(device('garden', 'pir', 'Garden motion'), 'binary_sensor.garden_motion', 'off', {
    device_class: 'motion',
  });
  entity(null, 'weather.home', 'sunny');
  entity(null, 'sun.sun', 'above_horizon', { elevation: 20 });
  entity(null, 'person.anna', 'home');
  // An entity of the owner's own with an area but no device (a template light).
  entity(null, 'light.garden_lights', 'off', {}, { areaId: 'garden_room' });

  return {
    states,
    registry: {
      source: 'websocket',
      floors: FLOORS.map((f) => ({ id: f.id, name: f.name, level: f.level })),
      areas,
      devices,
      entities,
    },
    floors: floorAreas,
  };
}

/** A plan with nothing drawn. */
export const blankPlan = (): Plan => ({ walls: [], openings: [], rooms: [], items: [] });
