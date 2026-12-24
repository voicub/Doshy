import { describe, expect, it } from 'vitest';
import { buildCandidates } from '@/features/racks/domain/rack-import.utils';
import { diag, registryOf, statesOf, type Dev } from './rack-import-lab-kit.fixture';

const pve = (id: string, name: string, model: 'Node' | 'VM', area?: string): Dev => ({
  id,
  name,
  model,
  platform: 'proxmoxve',
  ...(area ? { area } : {}),
  rows: [
    diag(`binary_sensor.${id}_status`, 'Status'),
    diag(`sensor.${id}_cpu_usage`, 'CPU usage'),
    diag(`sensor.${id}_uptime`, 'Uptime'),
  ],
});
const scan = (devices: Dev[], registry = registryOf(devices)) =>
  buildCandidates(statesOf(devices), registry);

describe('virtual machines', () => {
  it('are no equipment: they are named under the host that runs them', () => {
    const found = scan([
      pve('host', 'Atlas', 'Node', 'office'),
      pve('vm1', 'Web', 'VM', 'office'),
      pve('vm2', 'Backup', 'VM'),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      name: 'Atlas',
      kind: 'rg_server_2u',
      guests: ['Backup', 'Web'],
    });
  });

  it('go under the host of their own area when there are several hosts', () => {
    const found = scan([
      pve('h1', 'Atlas', 'Node', 'office'),
      pve('h2', 'Boreas', 'Node', 'homelab'),
      pve('vm1', 'Web', 'VM', 'homelab'),
      pve('vm2', 'Mail', 'VM'),
    ]);
    const by = Object.fromEntries(found.map((c) => [c.name, c.guests]));
    expect(by).toEqual({ Atlas: undefined, Boreas: ['Web'] });
  });

  it('are recognised by their entities when Home Assistant gave no registry (a snapshot button)', () => {
    const devices = [pve('host', 'Atlas', 'Node'), pve('vm1', 'Web', 'VM')];
    const states = statesOf(devices).concat({
      entity_id: 'button.vm1_create_snapshot',
      state: 'unknown',
      attributes: { friendly_name: 'Web Create snapshot' },
    });
    const found = buildCandidates(states, undefined);
    expect(found.map((c) => c.key)).toEqual(['stem:host']);
  });
});
