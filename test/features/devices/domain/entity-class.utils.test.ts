import { describe, expect, it } from 'vitest';
import {
  FAN_TERMS,
  HEATER_TERMS,
  LIGHT_TERMS,
  OUTLET_TERMS,
  type Term,
} from '@/features/devices/domain/entity-class-words.constants';
import {
  classifyEntity,
  classifyState,
  isFanEntity,
  isFanKind,
  isLightEntity,
  isLightKind,
} from '@/features/devices/domain/entity-class.utils';
import { state } from '@test/features/twin-sync/twin-house.fixture';

const named = (entity: string, name: string, kind?: string) =>
  classifyEntity({ entity, name, ...(kind ? { kind } : {}) });

describe('classifyEntity: what an entity is', () => {
  it('takes light.* as a light and fan.* as a fan, whatever they are called', () => {
    expect(named('light.hall', 'Hall').cls).toBe('light');
    expect(named('light.hall', 'Hall').by).toBe('domain');
    expect(named('fan.bedroom', 'Lamp').cls).toBe('fan');
    expect(named('light.fan_light', 'Fan').cls).toBe('light');
  });

  it('is only about switches and input booleans otherwise', () => {
    expect(named('sensor.fan_speed', 'Fan speed').cls).toBe('other');
    expect(named('climate.fan', 'Fan').cls).toBe('other');
    expect(named('input_boolean.bathroom_fan', 'Fan').cls).toBe('fan');
  });

  it('the owner two gang switch: the Fan gang is a fan and the Light gang a light, even when the plan draws the fan as a ceiling light', () => {
    const fan = named('switch.bathroom_switch_left', 'Fan', 'ceiling_light');
    expect(fan).toMatchObject({ cls: 'fan', by: 'name' });
    expect(fan.why).toBe('Named Fan, so it counts as a fan, not a light.');
    const light = named('switch.bathroom_switch_right', 'Light');
    expect(light).toMatchObject({ cls: 'light', by: 'name' });
    expect(light.why).toBe('Named Light, so it counts as a light.');
  });

  it('says only "fan" without "not a light" when no light fixture is involved', () => {
    expect(named('switch.bathroom_switch_left', 'Fan').why).toBe(
      'Named Fan, so it counts as a fan.',
    );
  });

  it('a switch that drives a light fixture and says nothing else is a light', () => {
    const c = named('switch.hall_relay', 'Hall relay', 'ceiling_light');
    expect(c).toMatchObject({ cls: 'light', by: 'fixture' });
    expect(c.why).toBe('It drives a light fixture, so it counts as a light.');
    expect(named('switch.hall_relay', 'Hall relay', 'ap_fan_floor').cls).toBe('switch');
    expect(named('switch.hall_relay', 'Hall relay').cls).toBe('switch');
  });

  it('the friendly name decides before the id, the id before the icon', () => {
    expect(named('switch.bathroom_fan', 'Bathroom light').cls).toBe('light');
    const byId = named('switch.bathroom_fan', 'Bathroom relay 2');
    expect(byId).toMatchObject({ cls: 'fan', by: 'id' });
    expect(byId.why).toBe('Its id says fan, so it counts as a fan.');
    expect(
      classifyEntity({ entity: 'switch.relay_2', name: 'Relay 2', icon: 'mdi:fan' }),
    ).toMatchObject({ cls: 'fan', by: 'icon' });
    expect(
      classifyEntity({ entity: 'switch.relay_2', name: 'Relay 2', icon: 'mdi:lightbulb' }).cls,
    ).toBe('light');
  });

  it('a name that says fan and light ("Fan light") is a light', () => {
    expect(named('switch.ceiling_fan_light', 'Ceiling fan light').cls).toBe('light');
    expect(named('switch.x', 'Fan and light').cls).toBe('light');
  });

  it('heaters are not lights either, and a plug is a light only on a light fixture', () => {
    expect(named('switch.boiler', 'Boiler', 'ceiling_light').cls).toBe('heater');
    expect(named('switch.plug_3', 'Smart plug').cls).toBe('outlet');
    expect(named('switch.plug_3', 'Smart plug', 'floor_lamp').cls).toBe('light');
    expect(classifyEntity({ entity: 'switch.a', name: 'A', deviceClass: 'outlet' }).cls).toBe(
      'outlet',
    );
    expect(
      classifyEntity({ entity: 'switch.a', name: 'A', deviceClass: 'outlet', kind: 'floor_lamp' })
        .cls,
    ).toBe('light');
    expect(named('switch.a', 'Lamp plug').cls).toBe('outlet');
  });

  it('does not take words that only contain a fan word', () => {
    for (const name of ['Event log', 'Prevent sleep', 'Fancy lights', 'Fancoil', 'Seventh'])
      expect(named('switch.x', name).cls, name).not.toBe('fan');
  });

  it('keeps a generic switch generic', () => {
    expect(named('switch.coffee', 'Coffee machine').cls).toBe('switch');
    expect(named('switch.coffee', 'Coffee machine').why).toBe('A plain switch.');
  });
});

describe('the word tables', () => {
  const rows: [string, readonly Term[], string][] = [
    ['fan', FAN_TERMS, 'fan'],
    ['light', LIGHT_TERMS, 'light'],
    ['heater', HEATER_TERMS, 'heater'],
    ['outlet', OUTLET_TERMS, 'outlet'],
  ];

  it('every row is lower case, ascii, of a sensible length and says where it comes from', () => {
    for (const [family, table] of rows)
      for (const t of table) {
        expect(t.term, `${family} ${t.term}`).toMatch(/^[a-z0-9]+$/);
        expect(t.langs.length).toBeGreaterThan(0);
        expect(t.example.length).toBeGreaterThan(0);
        if (t.mode === 'within') expect(t.term.length, t.term).toBeGreaterThanOrEqual(4);
      }
  });

  it('every example of a row is classified in its family', () => {
    for (const [, table, cls] of rows) {
      for (const t of table) {
        for (const ex of t.example.split(',').map((e) => e.trim())) {
          // an outlet row needs no fixture and a heater row no light word: examples are plain names
          const got = named('switch.example_1', ex).cls;
          expect(got, `${t.term}: ${ex}`).toBe(cls);
        }
      }
    }
  });

  it('covers the owner list of fan words in English, Romanian, German, French, Spanish and Italian', () => {
    for (const name of [
      'Fan',
      'Extractor',
      'Exhaust',
      'Ventilation',
      'Ventilator',
      'Vent',
      'Cooker hood',
      'Aerator',
      'Ventilatie',
      'Ventilație',
      'Lüfter',
      'Abluft',
      'Ventilateur',
      'Extracteur',
      'Ventilador',
      'Extractor de baño',
      'Ventola',
      'Badlüfter',
    ])
      expect(named('switch.x', name).cls, name).toBe('fan');
  });

  it('covers the common words for a light too', () => {
    for (const name of ['Light', 'Lights', 'Lamp', 'Lampe', 'Licht', 'Luz', 'Lumina', 'Lampa'])
      expect(named('switch.x', name).cls, name).toBe('light');
  });
});

describe('state helpers and kinds', () => {
  it('reads the friendly name, device class and icon of a state', () => {
    const fan = state('switch.bathroom_switch_left', 'on', { friendly_name: 'Fan' });
    expect(classifyState(fan.entity_id, fan, 'ceiling_light').cls).toBe('fan');
    expect(isFanEntity(fan.entity_id, fan)).toBe(true);
    expect(isLightEntity(fan.entity_id, fan, 'ceiling_light')).toBe(false);
    const plug = state('switch.p', 'on', { device_class: 'outlet' });
    expect(classifyState(plug.entity_id, plug).cls).toBe('outlet');
    expect(isLightEntity('switch.unknown_1', undefined, 'ceiling_light')).toBe(true);
  });

  it('knows which catalog kinds are light fixtures and which are fans', () => {
    expect(isLightKind('ceiling_light')).toBe(true);
    expect(isLightKind('ap_extractor_fan')).toBe(false);
    expect(isLightKind('nope')).toBe(false);
    expect(isLightKind(undefined)).toBe(false);
    expect(isFanKind('ap_extractor_fan')).toBe(true);
    expect(isFanKind('ceiling_light')).toBe(false);
  });
});
