import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { MAPPED_KINDS, pickFor, spotOf } from '@/features/twin-sync/domain/twin-kinds.utils';
import { state } from '@test/features/twin-sync/twin-house.fixture';

describe('the entity to kind table', () => {
  it('only names kinds the catalog has', () => {
    for (const kind of MAPPED_KINDS) expect(CATALOG[kind], kind).toBeDefined();
  });

  it('picks a lamp by the words in its name and a ceiling light otherwise', () => {
    expect(pickFor(state('light.hall', 'on'))?.kind).toBe('ceiling_light');
    expect(
      pickFor(state('light.sofa_floor_lamp', 'on', { friendly_name: 'Sofa floor lamp' }))?.kind,
    ).toBe('floor_lamp');
    expect(pickFor(state('light.bed_strip', 'on', { friendly_name: 'Bed LED strip' }))?.kind).toBe(
      'dc_led_strip_2m',
    );
  });

  it('maps media players by device class and name', () => {
    expect(pickFor(state('media_player.lg', 'off', { device_class: 'tv' }))?.kind).toBe(
      'ap_tv_55_wall',
    );
    expect(pickFor(state('media_player.bar', 'off', { friendly_name: 'Soundbar' }))?.kind).toBe(
      'ap_soundbar',
    );
    expect(pickFor(state('media_player.echo', 'off'))?.kind).toBe('ap_speaker_smart');
  });

  it('turns contact sensors and blinds into openings to bind, and a plug into a plug', () => {
    expect(pickFor(state('binary_sensor.w', 'off', { device_class: 'window' }))).toMatchObject({
      role: 'contact',
      contactOn: 'window',
    });
    expect(pickFor(state('binary_sensor.d', 'off', { device_class: 'door' }))).toMatchObject({
      role: 'contact',
      contactOn: 'door',
    });
    expect(pickFor(state('cover.b', 'open', { device_class: 'blind' }))).toMatchObject({
      role: 'contact',
      contactOn: 'window',
    });
    expect(pickFor(state('switch.p', 'on', { device_class: 'outlet' }))?.kind).toBe(
      'sn_power_plug',
    );
    expect(pickFor(state('sensor.t', '20', { device_class: 'temperature' }))?.role).toBe('temp');
  });

  it('has no marker for helpers, batteries, the weather, people, diagnostics and disabled entities', () => {
    for (const s of [
      state('input_boolean.x', 'off'),
      state('weather.home', 'sunny'),
      state('person.anna', 'home'),
      state('binary_sensor.b', 'off', { device_class: 'battery' }),
      state('sensor.b', '90', { device_class: 'battery' }),
      state('update.fw', 'off'),
    ])
      expect(pickFor(s), s.entity_id).toBeNull();
    const reg = {
      id: 'light.x',
      deviceId: null,
      areaId: null,
      disabled: false,
      hidden: false,
      category: 'diagnostic' as const,
    };
    expect(pickFor(state('light.x', 'on'), reg)).toBeNull();
    expect(pickFor(state('light.x', 'on'), { ...reg, category: null, disabled: true })).toBeNull();
    expect(pickFor(state('light.x', 'on'), { ...reg, category: null, hidden: true })).toBeNull();
  });

  it('knows where a piece goes in a room from the catalog', () => {
    expect(spotOf('ceiling_light')).toBe('ceiling');
    expect(spotOf('sn_contact')).toBe('wall');
    expect(spotOf('floor_lamp')).toBe('floor');
    expect(spotOf('unknown_kind')).toBe('floor');
  });
});

describe('a switch that says what it is', () => {
  it('maps a switch named Fan, Extractor or Ventilation to the extractor fan, not a ceiling light', () => {
    for (const name of ['Fan', 'Bathroom extractor', 'Ventilation', 'Lüfter'])
      expect(
        pickFor(state('switch.bathroom_switch_left', 'on', { friendly_name: name })),
        name,
      ).toMatchObject({ kind: 'ap_extractor_fan', label: 'fan', role: 'item' });
    expect(pickFor(state('switch.x', 'on', { friendly_name: 'Ceiling fan' }))?.kind).toBe(
      'ap_ceiling_fan',
    );
    expect(spotOf('ap_extractor_fan')).toBe('ceiling');
  });

  it('keeps a switch named Light or Lamp a light, a plug a plug and anything else a marker', () => {
    expect(
      pickFor(state('switch.bathroom_switch_right', 'on', { friendly_name: 'Light' })),
    ).toMatchObject({
      kind: 'ceiling_light',
      label: 'light',
    });
    expect(pickFor(state('switch.s', 'on', { friendly_name: 'Floor lamp' }))?.kind).toBe(
      'floor_lamp',
    );
    expect(pickFor(state('switch.p', 'on', { friendly_name: 'Lamp plug' }))?.kind).toBe(
      'sn_power_plug',
    );
    expect(pickFor(state('switch.coffee', 'on', { friendly_name: 'Coffee machine' }))?.kind).toBe(
      'marker',
    );
  });

  it('a real light entity wins the device over its Light switch', () => {
    const light = pickFor(state('light.x', 'on'));
    const sw = pickFor(state('switch.y', 'on', { friendly_name: 'Light' }));
    expect(light!.priority).toBeLessThan(sw!.priority);
  });
});
