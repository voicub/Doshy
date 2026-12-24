import { describe, expect, it } from 'vitest';
import type { Member } from '@/features/racks/domain/rack-import-group.utils';
import { extrasOf, primaryOf } from '@/features/racks/domain/rack-import-link.utils';
import { entityRole } from '@/features/racks/domain/rack-readout.utils';
import { st } from './rack-import.fixture';

const member = (id: string, attrs: Parameters<typeof st>[2] = {}, state = '1'): Member => {
  const state1 = st(id, state, attrs);
  return { id, st: state1, role: entityRole(id, state1) };
};

describe('primaryOf', () => {
  it('prefers the status sensor of the thing itself to a tracker that only says the router sees it', () => {
    const p = primaryOf([
      member('device_tracker.ubuntu_server', {}, 'home'),
      member('binary_sensor.thor_status', {}, 'on'),
      member('binary_sensor.thor_backup_status', {}, 'on'),
    ]);
    expect(p?.id).toBe('binary_sensor.thor_status');
  });

  it('keeps the tracker first when there is no status sensor, then a link sensor before a plain one', () => {
    expect(
      primaryOf([
        member('binary_sensor.dongle_vpn', {}, 'on'),
        member('device_tracker.dongle', {}, 'home'),
      ])?.id,
    ).toBe('device_tracker.dongle');
    expect(
      primaryOf([
        member('binary_sensor.dongle_vpn', {}, 'on'),
        member('binary_sensor.dongle_internet', {}, 'on'),
      ])?.id,
    ).toBe('binary_sensor.dongle_internet');
  });
});

describe('extrasOf', () => {
  it('links a live reading before the capacity of the same role (max cpu)', () => {
    const extras = extrasOf(
      [
        member('sensor.thor_max_cpu', { unit_of_measurement: '%' }),
        member('sensor.thor_cpu_usage', { unit_of_measurement: '%' }),
      ],
      undefined,
    );
    expect(extras.map((m) => m.id)).toEqual(['sensor.thor_cpu_usage']);
  });
});
