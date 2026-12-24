import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  deviceStatus,
  serviceCountText,
  serviceState,
  serviceSummary,
  serviceViews,
  stoppedServices,
} from '@/features/racks/domain/rack-service.utils';
import type { ServiceSpec } from '@/features/racks/domain/rack.model';
import { st } from '@test/features/racks/domain/rack-import.fixture';

const states = (...list: HAState[]): Record<string, HAState> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

const svcs: ServiceSpec[] = [
  { label: 'Home Assistant', kind: 'vm', entity: 'sensor.ha_status' },
  { label: 'Pi-hole', kind: 'container', entity: 'binary_sensor.pihole' },
  { label: 'Plex', kind: 'app', entity: 'sensor.plex_status' },
  { label: 'SMB', kind: 'service' },
  { label: 'Backups', kind: 'storage', entity: 'update.backups' },
];

const live = states(
  st('sensor.ha_status', 'running'),
  st('binary_sensor.pihole', 'on'),
  st('sensor.plex_status', 'stopped'),
  st('update.backups', 'on'),
);

describe('serviceState', () => {
  it('reads the words of a status sensor, a binary sensor and an update', () => {
    expect(serviceState(svcs[0], live)).toBe('running');
    expect(serviceState(svcs[1], live)).toBe('running');
    expect(serviceState(svcs[2], live)).toBe('stopped');
    expect(serviceState(svcs[4], live)).toBe('update');
  });

  it('is unavailable without an entity, without a state or when unavailable, never running', () => {
    expect(serviceState(svcs[3], live)).toBe('unavailable');
    expect(serviceState({ entity: 'sensor.gone' }, live)).toBe('unavailable');
    expect(serviceState(svcs[0], states(st('sensor.ha_status', 'unavailable')))).toBe(
      'unavailable',
    );
  });
});

describe('serviceViews', () => {
  const views = serviceViews({ services: svcs }, live);

  it('names each state with a word and keeps the order and index', () => {
    expect(views.map((v) => [v.index, v.label, v.word])).toEqual([
      [0, 'Home Assistant', 'Running'],
      [1, 'Pi-hole', 'Running'],
      [2, 'Plex', 'Stopped'],
      [3, 'SMB', 'Unavailable'],
      [4, 'Backups', 'Update available'],
    ]);
  });

  it('is empty for a device without services', () => {
    expect(serviceViews({}, live)).toEqual([]);
  });

  it('summarises, counting an update as running', () => {
    expect(serviceSummary(views)).toBe('3 of 5 running');
  });
});

describe('counts and the LED', () => {
  it('counts services in words, empty for none', () => {
    expect(serviceCountText({ services: svcs })).toBe('5 services');
    expect(serviceCountText({ services: [svcs[0]] })).toBe('1 service');
    expect(serviceCountText({})).toBe('');
  });

  it('lists only the stopped ones (an unavailable one is not known to be down)', () => {
    expect(stoppedServices({ services: svcs }, live)).toHaveLength(1);
  });

  it('turns an on device amber for a stopped service, but leaves an off one off', () => {
    const on = st('switch.nas', 'on');
    const off = st('switch.nas', 'off');
    const item = { entity: 'switch.nas', services: svcs };
    expect(deviceStatus(item, { ...live, [on.entity_id]: on })).toBe('problem');
    expect(deviceStatus(item, { ...live, [off.entity_id]: off })).toBe('off');
    expect(
      deviceStatus({ entity: 'switch.nas', services: [svcs[0]] }, { ...live, [on.entity_id]: on }),
    ).toBe('on');
  });
});
