import { describe, expect, it } from 'vitest';
import {
  activityOf,
  entityRole,
  fanSpinning,
  ledClass,
  readoutOf,
  statusOf,
} from '@/features/racks/domain/rack-readout.utils';
import { LED } from '@/features/racks/domain/rack-role-words.constants';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { st } from '@test/features/racks/domain/rack-import.fixture';

const states = (...list: HAState[]): Record<string, HAState> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

describe('entityRole', () => {
  it.each([
    ['sensor.nas_power', { unit_of_measurement: 'W' }, 'power'],
    ['sensor.rack_draw', { device_class: 'power', unit_of_measurement: 'kW' }, 'power'],
    ['sensor.usw_24_poe_power', {}, 'power'],
    ['sensor.usw_24_poe_poe_power', { unit_of_measurement: 'W' }, 'poe'],
    ['sensor.sw_poe_budget', {}, 'poe'],
    ['sensor.pve_cpu_temperature', { unit_of_measurement: '°C' }, 'temperature'],
    ['sensor.x_temp', { unit_of_measurement: '°F' }, 'temperature'],
    ['sensor.pve_cpu_used', { unit_of_measurement: '%' }, 'cpu'],
    ['sensor.truenas_memory_usage', { unit_of_measurement: '%' }, 'memory'],
    ['sensor.truenas_pool_main_usage', { unit_of_measurement: '%' }, 'disk'],
    ['sensor.ups_battery_charge', { unit_of_measurement: '%' }, 'battery'],
    ['sensor.ups_battery_runtime', { unit_of_measurement: 's' }, 'runtime'],
    ['sensor.ups_load', { unit_of_measurement: '%' }, 'load'],
    ['sensor.nas_uptime', { unit_of_measurement: 's' }, 'uptime'],
    ['sensor.nas_fan_speed', { unit_of_measurement: 'rpm' }, 'fan'],
    ['sensor.wan_download', { unit_of_measurement: 'MB/s' }, 'traffic'],
    ['sensor.ups_status', {}, 'state'],
    ['sensor.nas_energy', { unit_of_measurement: 'kWh', device_class: 'energy' }, 'other'],
    ['sensor.pi_hole_dns_queries_today', {}, 'other'],
    ['fan.rack_fan', {}, 'fan'],
    ['device_tracker.nas', {}, 'state'],
    ['binary_sensor.udm_wan_port', {}, 'port'],
    ['switch.usw_24_poe_port_3_poe', {}, 'port'],
    ['switch.pi_hole', {}, 'state'],
    ['light.shelf', {}, 'other'],
  ] as const)('%s is %s', (id, attrs, role) => {
    expect(entityRole(id, st(id, '1', attrs))).toBe(role);
  });

  it('reads the level of a UPS as its battery, and a level of anything else as nothing special', () => {
    expect(entityRole('sensor.smart_ups_1500_usb_level')).toBe('battery');
    expect(entityRole('sensor.water_tank_level')).toBe('other');
  });

  it('classifies by id alone when no state is known', () => {
    expect(entityRole('sensor.nas_cpu_load')).toBe('cpu');
  });
});

describe('statusOf', () => {
  const status = (id: string, state: string, attrs: HAState['attributes'] = {}) =>
    statusOf({ entity: id }, states(st(id, state, attrs)));

  it('maps trackers, connectivity sensors and switches', () => {
    expect(status('device_tracker.nas', 'home')).toBe('on');
    expect(status('device_tracker.nas', 'not_home')).toBe('off');
    expect(status('binary_sensor.nas_link', 'on', { device_class: 'connectivity' })).toBe('on');
    expect(status('binary_sensor.nas_link', 'off', { device_class: 'connectivity' })).toBe('off');
    expect(status('switch.pi_hole', 'on')).toBe('on');
    expect(status('switch.pi_hole', 'off')).toBe('off');
  });

  it('reports unavailable, unknown, missing and unlinked as unknown', () => {
    expect(status('switch.pi_hole', 'unavailable')).toBe('unknown');
    expect(status('switch.pi_hole', 'unknown')).toBe('unknown');
    expect(statusOf({ entity: 'switch.gone' }, {})).toBe('unknown');
    expect(statusOf({}, {})).toBe('unknown');
  });

  it('reports a problem sensor that is on, an update waiting and error-like states as problem', () => {
    expect(status('binary_sensor.nas_disk', 'on', { device_class: 'problem' })).toBe('problem');
    expect(status('binary_sensor.nas_disk', 'off', { device_class: 'problem' })).toBe('on');
    expect(status('update.nas', 'on')).toBe('problem');
    expect(status('sensor.ups_status', 'OB')).toBe('problem');
    expect(status('sensor.nas_state', 'error')).toBe('problem');
    expect(status('sensor.ups_status', 'OL')).toBe('on');
    expect(status('sensor.nas_state', 'offline')).toBe('off');
  });

  it('gives each status a class name, never a hex', () => {
    for (const s of ['on', 'off', 'problem', 'unknown'] as const) {
      expect(ledClass(s)).toMatch(/^rack-led-/);
      expect(JSON.stringify(LED[s])).not.toMatch(/#[0-9a-f]{3,6}/i);
    }
    expect(LED.unknown.dashed).toBe(true);
  });
});

describe('readoutOf', () => {
  const NOW = Date.parse('2026-05-01T12:00:00Z');
  const nas = states(
    st('sensor.nas_power', '84', { unit_of_measurement: 'W' }),
    st('sensor.nas_temp', '58', { unit_of_measurement: '°C' }),
    st('sensor.nas_cpu', '93', { unit_of_measurement: '%' }),
    st('sensor.nas_memory', '40', { unit_of_measurement: '%' }),
    st('sensor.nas_uptime', '3900', { unit_of_measurement: 's' }),
  );

  it('picks at most three chips, in the order that suits a server', () => {
    const chips = readoutOf(
      { entity: 'device_tracker.nas', entities: Object.keys(nas) },
      { gear: { role: 'server', u: 2, width: '19' } },
      nas,
      NOW,
    );
    expect(chips.map((c) => c.label)).toEqual(['CPU', 'Temp', 'Power']);
    expect(chips[0]).toMatchObject({ text: '93%', level: 'bad', id: 'sensor.nas_cpu' });
    expect(chips[1]).toMatchObject({ text: '58 °C', level: 'warn' });
    expect(chips[2].text).toBe('84 W');
  });

  it('shows the UPS as battery, runtime and load', () => {
    const ups = states(
      st('sensor.ups_battery_charge', '35', { unit_of_measurement: '%' }),
      st('sensor.ups_battery_runtime', '480', { unit_of_measurement: 's' }),
      st('sensor.ups_load', '23', { unit_of_measurement: '%' }),
      st('sensor.ups_power', '120', { unit_of_measurement: 'W' }),
    );
    const chips = readoutOf(
      { entities: Object.keys(ups) },
      { gear: { role: 'ups', u: 2, width: '19' } },
      ups,
      NOW,
    );
    expect(chips.map((c) => [c.label, c.text, c.level])).toEqual([
      ['Battery', '35%', 'warn'],
      ['Runtime', '8 min', 'warn'],
      ['Load', '23%', 'ok'],
    ]);
  });

  it('counts the ports that are up and formats uptime from a boot time', () => {
    const sw = states(
      st('binary_sensor.udm_wan_port', 'on'),
      st('binary_sensor.udm_lan_port_1', 'off'),
      st('binary_sensor.udm_lan_port_2', 'on'),
      st('sensor.udm_boot', '2026-04-28T08:30:00Z', { device_class: 'timestamp' }),
    );
    const chips = readoutOf({ entities: Object.keys(sw) }, undefined, sw, NOW);
    expect(chips.find((c) => c.label === 'Ports')?.text).toBe('2/3 up');
    expect(chips.find((c) => c.label === 'Uptime')?.text).toBe('3 d 3 h');
  });

  it('skips missing, unavailable and unknown readings without throwing', () => {
    const s = states(
      st('sensor.nas_power', 'unavailable', { unit_of_measurement: 'W' }),
      st('sensor.nas_temp', 'unknown', { unit_of_measurement: '°C' }),
      st('sensor.nas_cpu', 'nan', { unit_of_measurement: '%' }),
    );
    expect(
      readoutOf(
        { entities: ['sensor.nas_power', 'sensor.nas_temp', 'sensor.nas_cpu', 'sensor.gone'] },
        undefined,
        s,
        NOW,
      ),
    ).toEqual([]);
  });

  it('shows Fahrenheit as Celsius', () => {
    const s = states(st('sensor.nas_temp', '104', { unit_of_measurement: '°F' }));
    expect(readoutOf({ entities: ['sensor.nas_temp'] }, undefined, s, NOW)[0].text).toBe('40 °C');
  });
});

describe('activityOf and fanSpinning', () => {
  it('scales traffic and CPU to 0..1 and is 0 with neither', () => {
    const s = states(
      st('sensor.wan_download', '125', { unit_of_measurement: 'MB/s' }),
      st('sensor.nas_cpu', '40', { unit_of_measurement: '%' }),
      st('sensor.nas_temp', '40', { unit_of_measurement: '°C' }),
    );
    expect(activityOf({ entities: ['sensor.wan_download'] }, s)).toBeCloseTo(1, 5);
    expect(activityOf({ entities: ['sensor.nas_cpu'] }, s)).toBeCloseTo(0.4, 5);
    expect(activityOf({ entities: ['sensor.nas_temp'] }, s)).toBe(0);
    expect(activityOf({}, s)).toBe(0);
    expect(activityOf({ entities: ['sensor.gone'] }, s)).toBe(0);
  });

  it('spins for a fan reading, a fan entity that is on, or power above idle', () => {
    const s = states(
      st('sensor.nas_fan', '900', { unit_of_measurement: 'rpm' }),
      st('sensor.nas_fan0', '0', { unit_of_measurement: 'rpm' }),
      st('fan.rack', 'on'),
      st('fan.rack_off', 'off'),
      st('sensor.nas_power', '80', { unit_of_measurement: 'W' }),
      st('sensor.nas_power_idle', '3', { unit_of_measurement: 'W' }),
    );
    expect(fanSpinning({ entities: ['sensor.nas_fan'] }, s)).toBe(true);
    expect(fanSpinning({ entities: ['sensor.nas_fan0'] }, s)).toBe(false);
    expect(fanSpinning({ entities: ['fan.rack'] }, s)).toBe(true);
    expect(fanSpinning({ entities: ['fan.rack_off'] }, s)).toBe(false);
    expect(fanSpinning({ entities: ['sensor.nas_power'] }, s)).toBe(true);
    expect(fanSpinning({ entities: ['sensor.nas_power_idle'] }, s)).toBe(false);
    expect(fanSpinning({}, s)).toBe(false);
  });
});
