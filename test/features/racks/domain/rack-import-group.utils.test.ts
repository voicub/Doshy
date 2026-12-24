import { describe, expect, it } from 'vitest';
import { buildCandidates } from '@/features/racks/domain/rack-import.utils';
import { r, registryOf, statesOf, type Dev } from './rack-import-lab-kit.fixture';

const LEVEL = 'sensor.macbook_smart_ups_1500_fw_653_18_usb_level';
const STATE = 'sensor.macbook_smart_ups_1500_fw_653_18_usb_state';
const laptop: Dev = {
  id: 'mac',
  name: 'MACBOOK',
  maker: 'Apple',
  model: 'Mac15,13',
  platform: 'mobile_app',
  rows: [
    r('device_tracker.macbook', 'MacBook'),
    r('sensor.macbook_internal_battery_level', 'Internal battery level'),
    r(LEVEL, 'Smart-UPS 1500 FW:653.18 USB Level'),
    r(STATE, 'Smart-UPS 1500 FW:653.18 USB State'),
  ],
};

describe('an entity that names a UPS', () => {
  it.each([
    ['with the device registry', registryOf([laptop])],
    ['without it', undefined],
  ])('is a 2U UPS of its own even though a phone app reports it (%s)', (_t, registry) => {
    const found = buildCandidates(statesOf([laptop]), registry);
    const ups = found.find((c) => c.kind === 'rg_ups_2u');
    expect(ups).toMatchObject({ u: 2, primary: STATE, extras: [LEVEL], confidence: 'medium' });
    expect(found.filter((c) => c.kind.startsWith('rg_ups'))).toHaveLength(1);
    // the Mac itself is no rack equipment
    expect(found.flatMap((c) => [c.primary, ...c.extras, ...c.unlinked])).not.toContain(
      'device_tracker.macbook',
    );
  });

  it('is named without the name of the device that reports it, nor its firmware', () => {
    const ups = buildCandidates(statesOf([laptop]), registryOf([laptop]))[0];
    expect(ups.name).toBe('Smart-UPS 1500');
  });

  it('keeps a real UPS device whole', () => {
    const real: Dev = {
      id: 'ups',
      name: 'Rack UPS',
      maker: 'APC',
      platform: 'apcupsd',
      rows: [
        r('sensor.rack_ups_status', 'Status'),
        r('sensor.rack_ups_battery_charge', 'Battery charge'),
      ],
    };
    const found = buildCandidates(statesOf([real]), registryOf([real]));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ key: 'dev:ups', kind: 'rg_ups_2u', name: 'Rack UPS' });
  });
});
