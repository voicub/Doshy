import { describe, expect, it } from 'vitest';
import {
  entityAreas,
  guessLevel,
  parseRegistry,
  registryFromTemplate,
  registryFromWs,
} from '@/features/twin-sync/domain/twin-registry.model';

const ws = () =>
  registryFromWs({
    floors: [{ floor_id: 'up', name: 'Upstairs', level: 1 }, { name: 'no id' }],
    areas: [{ area_id: 'bed', name: 'Bedroom', floor_id: 'up' }, { area_id: 'hall' }],
    devices: [
      { id: 'd1', name_by_user: 'Lamp', name: 'Hue', area_id: 'bed', disabled_by: null },
      { id: 'd2', name: 'Old', area_id: null, disabled_by: 'user', via_device_id: 'd1' },
    ],
    entities: [
      { entity_id: 'light.lamp', device_id: 'd1', area_id: null },
      {
        entity_id: 'sensor.override',
        device_id: 'd1',
        area_id: 'hall',
        entity_category: 'diagnostic',
      },
      { entity_id: 'switch.off', device_id: 'd2', disabled_by: 'integration', hidden_by: 'user' },
      { entity_id: 'not an entity' },
    ],
  });

describe('registryFromWs', () => {
  it('keeps the usable rows and drops the broken ones', () => {
    const r = ws();
    expect(r.source).toBe('websocket');
    expect(r.floors).toEqual([{ id: 'up', name: 'Upstairs', level: 1 }]);
    expect(r.areas.map((a) => [a.id, a.name, a.floorId])).toEqual([
      ['bed', 'Bedroom', 'up'],
      ['hall', 'hall', null],
    ]);
    expect(r.entities.map((e) => e.id)).toEqual(['light.lamp', 'sensor.override', 'switch.off']);
  });

  it('reads disabled, hidden and diagnostic flags and prefers the name the owner gave a device', () => {
    const r = ws();
    expect(r.devices[0].name).toBe('Lamp');
    expect(r.devices[1].disabled).toBe(true);
    const off = r.entities.find((e) => e.id === 'switch.off');
    expect(off).toMatchObject({ disabled: true, hidden: true });
    expect(r.entities.find((e) => e.id === 'sensor.override')?.category).toBe('diagnostic');
  });

  it('keeps the device a device hangs off (the host of a guest) and only when there is one', () => {
    const r = ws();
    expect(r.devices[0].viaDeviceId).toBeUndefined();
    expect(r.devices[1].viaDeviceId).toBe('d1');
  });

  it('caps every list', () => {
    const many = Array.from({ length: 12_000 }, (_, i) => ({ entity_id: `sensor.s${i}` }));
    expect(
      registryFromWs({ floors: [], areas: [], devices: [], entities: many }).entities,
    ).toHaveLength(10_000);
  });
});

describe('entityAreas', () => {
  it('lets the entity override its device and otherwise follows the device', () => {
    const map = entityAreas(ws());
    expect(map.get('light.lamp')).toBe('bed');
    expect(map.get('sensor.override')).toBe('hall');
    expect(map.get('switch.off')).toBeNull();
  });
});

describe('registryFromTemplate', () => {
  it('turns the area rows into registry rows that carry only the area', () => {
    const r = registryFromTemplate({
      floors: [{ id: 'g', name: 'Ground' }],
      areas: [
        {
          id: 'kitchen',
          name: 'Kitchen',
          floor: 'g',
          entities: ['light.k', 'light.k', 'bad id', 7],
        },
        { id: 'attic', name: 'Attic', floor: null, entities: [] },
      ],
    });
    expect(r.source).toBe('template');
    expect(r.devices).toEqual([]);
    expect(r.entities.map((e) => [e.id, e.areaId])).toEqual([['light.k', 'kitchen']]);
    expect(r.areas.map((a) => a.floorId)).toEqual(['g', null]);
  });

  it('survives an answer that is not the expected shape', () => {
    expect(registryFromTemplate('nope')).toMatchObject({ areas: [], entities: [], floors: [] });
  });
});

describe('parseRegistry', () => {
  it('accepts what the server sends and refuses anything else', () => {
    const r = ws();
    expect(parseRegistry(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(parseRegistry(null)).toBeNull();
    expect(parseRegistry({ areas: [] })).toBeNull();
  });
});

describe('guessLevel', () => {
  it('reads the level from the usual floor names, in English and German', () => {
    expect(guessLevel('Basement')).toBe(-1);
    expect(guessLevel('Keller')).toBe(-1);
    expect(guessLevel('Ground floor')).toBe(0);
    expect(guessLevel('Erdgeschoss')).toBe(0);
    expect(guessLevel('First floor')).toBe(1);
    expect(guessLevel('Second floor')).toBe(2);
    expect(guessLevel('Attic')).toBe(9);
    expect(guessLevel('The tower')).toBeNull();
  });

  it('is what the template fallback uses, because the template API gives no level numbers', () => {
    const r = registryFromTemplate({
      floors: [
        { id: 'a', name: 'First floor' },
        { id: 'b', name: 'Basement' },
        { id: 'c', name: 'Ground floor' },
      ],
      areas: [],
    });
    expect(r.floors.map((f) => f.level)).toEqual([1, -1, 0]);
  });
});
