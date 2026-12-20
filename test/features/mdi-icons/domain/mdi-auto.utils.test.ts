import { describe, expect, it } from 'vitest';
import { autoIconName, iconChoice } from '@/features/mdi-icons/domain/mdi-auto.utils';

describe('autoIconName', () => {
  it('takes the icon Home Assistant names for the entity, only when it is an mdi one', () => {
    expect(autoIconName('light.hall', 'on', { icon: 'mdi:ceiling-light' })).toBe('ceiling-light');
    expect(autoIconName('light.hall', 'on', { icon: 'hass:bulb' })).toBe('lightbulb');
  });

  it('gives only the entity own icon when asked for the attribute only', () => {
    expect(autoIconName('sensor.t', '3', { device_class: 'temperature' }, true)).toBeUndefined();
    expect(autoIconName('sensor.t', '3', { icon: 'mdi:sun-thermometer' }, true)).toBe(
      'sun-thermometer',
    );
  });

  it('follows the state for doors, covers and locks', () => {
    expect(autoIconName('binary_sensor.door', 'on', { device_class: 'door' })).toBe('door-open');
    expect(autoIconName('binary_sensor.door', 'off', { device_class: 'door' })).toBe('door-closed');
    expect(autoIconName('cover.blind', 'opening', { device_class: 'blind' })).toBe('blinds-open');
    expect(autoIconName('cover.x', 'closed', {})).toBe('window-shutter');
    expect(autoIconName('lock.front', 'unlocked', {})).toBe('lock-open-variant');
    expect(autoIconName('lock.front', 'locked', {})).toBe('lock');
  });

  it('falls back to the device class and then the domain', () => {
    expect(autoIconName('sensor.t', '3', { device_class: 'temperature' })).toBe('thermometer');
    expect(autoIconName('sensor.t', '3', { device_class: 'unheard-of' })).toBe('eye');
    expect(autoIconName('media_player.tv', 'on', { device_class: 'tv' })).toBe('television');
    expect(autoIconName('switch.plug', 'on', { device_class: 'outlet' })).toBe('power-plug');
    expect(autoIconName('fan.bedroom', 'on', {})).toBe('fan');
  });

  it('has nothing for a domain it does not know, and never reads the prototype', () => {
    expect(autoIconName('toaster.x', 'on', {})).toBeUndefined();
    expect(autoIconName('sensor.x', '1', { device_class: 'constructor' })).toBe('eye');
  });
});

describe('iconChoice', () => {
  const state = { state: 'on', attributes: { device_class: 'door' } };

  it('lets the pick of the owner win, Doshy icon first', () => {
    expect(iconChoice({ icon: 'filament' }, 'binary_sensor.d', state, 'ha').own).toBe('filament');
    expect(iconChoice({ icon: 'mdi:lamp' }, 'binary_sensor.d', state, 'ha')).toEqual({
      mdi: 'lamp',
    });
  });

  it('uses the automatic icon of Home Assistant only when that is the chosen source', () => {
    expect(iconChoice(undefined, 'binary_sensor.d', { ...state }, 'doshy')).toEqual({});
    expect(iconChoice(undefined, 'binary_sensor.d', { ...state }, 'ha')).toEqual({
      mdi: 'door-open',
    });
  });

  it('has none for a device without states or an entity', () => {
    expect(iconChoice(undefined, undefined, undefined, 'ha')).toEqual({});
  });
});

describe('a switch that says what it is', () => {
  it('gets the fan icon or the bulb, a plain switch the toggle, and an own icon from Home Assistant wins', () => {
    expect(autoIconName('switch.bathroom_switch_left', 'on', { friendly_name: 'Fan' })).toBe('fan');
    expect(autoIconName('switch.bathroom_switch_right', 'on', { friendly_name: 'Light' })).toBe(
      'lightbulb',
    );
    expect(autoIconName('switch.coffee', 'on', { friendly_name: 'Coffee machine' })).toBe(
      'toggle-switch',
    );
    expect(autoIconName('switch.x', 'on', { friendly_name: 'Fan', icon: 'mdi:fan-speed-3' })).toBe(
      'fan-speed-3',
    );
  });
});
