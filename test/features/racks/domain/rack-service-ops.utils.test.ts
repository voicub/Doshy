import { describe, expect, it } from 'vitest';
import {
  addService,
  removeService,
  renameService,
  setServiceEntity,
  setServiceKind,
} from '@/features/racks/domain/rack-service-ops.utils';
import { MAX_SERVICES, type ServiceSpec } from '@/features/racks/domain/rack.model';

const a: ServiceSpec = { label: 'Plex', kind: 'app', entity: 'sensor.plex' };
const b: ServiceSpec = { label: 'Pi-hole', kind: 'container' };
const item = { services: [a, b] };

describe('addService', () => {
  it('appends a trimmed service and leaves the item alone', () => {
    expect(addService(item, { label: '  SMB ', kind: 'service' })).toEqual({
      services: [a, b, { label: 'SMB', kind: 'service' }],
    });
    expect(item.services).toEqual([a, b]);
  });

  it('refuses a duplicate name (any case), an empty one and a 25th, with a reason', () => {
    expect(addService(item, { label: 'plex', kind: 'vm' })).toEqual({
      reason: 'A service with that name is already listed.',
    });
    expect(addService(item, { label: ' ', kind: 'vm' })).toHaveProperty('reason');
    const full = {
      services: Array.from({ length: MAX_SERVICES }, (_, i): ServiceSpec => ({
        label: `s${i}`,
        kind: 'vm',
      })),
    };
    expect(addService(full, { label: 'one more', kind: 'vm' })).toHaveProperty('reason');
  });
});

describe('removeService', () => {
  it('drops one, and answers undefined when the list is empty', () => {
    expect(removeService(item, 0)).toEqual({ services: [b] });
    expect(removeService({ services: [a] }, 0)).toEqual({ services: undefined });
    expect(removeService(item, 5)).toHaveProperty('reason');
  });
});

describe('renameService', () => {
  it('renames in place, and may keep its own name', () => {
    expect(renameService(item, 1, 'Pi-hole 2')).toEqual({
      services: [a, { label: 'Pi-hole 2', kind: 'container' }],
    });
    expect(renameService(item, 0, 'PLEX')).toEqual({ services: [{ ...a, label: 'PLEX' }, b] });
  });

  it('refuses a name another service has', () => {
    expect(renameService(item, 1, 'plex')).toHaveProperty('reason');
  });
});

describe('setServiceEntity and kind', () => {
  it('links, relinks and unlinks the status entity', () => {
    expect(setServiceEntity(item, 1, 'binary_sensor.pihole')).toEqual({
      services: [a, { ...b, entity: 'binary_sensor.pihole' }],
    });
    expect(setServiceEntity(item, 0, undefined)).toEqual({
      services: [{ label: 'Plex', kind: 'app' }, b],
    });
  });

  it('changes the kind', () => {
    expect(setServiceKind(item, 1, 'vm')).toEqual({ services: [a, { ...b, kind: 'vm' }] });
    expect(setServiceKind(item, 9, 'vm')).toHaveProperty('reason');
  });
});
