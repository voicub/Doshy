import { describe, expect, it } from 'vitest';
import { buildCandidates, scanImport } from '@/features/racks/domain/rack-import.utils';
import { diag, registryOf, statesOf, type Dev } from './rack-import-lab-kit.fixture';

const pve = (id: string, name: string, model: 'Node' | 'VM' | 'Container', area?: string): Dev => ({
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

describe('virtual machines and containers', () => {
  it('are no equipment: they are services of the only host there is', () => {
    const found = scan([
      pve('host', 'Atlas', 'Node', 'office'),
      pve('vm1', 'Web', 'VM', 'office'),
      pve('vm2', 'Backup', 'VM'),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ name: 'Atlas', kind: 'rg_server_2u' });
    expect(found[0].services?.map((s) => [s.label, s.kind, s.entity])).toEqual([
      ['Backup', 'vm', 'binary_sensor.vm2_status'],
      ['Web', 'vm', 'binary_sensor.vm1_status'],
    ]);
    expect(found[0].services?.[1].entities).toEqual(['sensor.vm1_cpu_usage', 'sensor.vm1_uptime']);
  });

  it('go to the node their registry parent names when there are several hosts', () => {
    const found = scan([
      pve('h1', 'Atlas', 'Node', 'office'),
      pve('h2', 'Boreas', 'Node', 'homelab'),
      { ...pve('vm1', 'Web', 'VM', 'homelab'), via: 'h2' },
      { ...pve('vm2', 'Mail', 'Container'), via: 'h1' },
    ]);
    const by = Object.fromEntries(found.map((c) => [c.name, c.services?.map((s) => s.label)]));
    expect(by).toEqual({ Atlas: ['Mail'], Boreas: ['Web'] });
    expect(found.find((c) => c.name === 'Atlas')?.services?.[0].kind).toBe('container');
  });

  it('stay loose when several hosts exist and the registry names no parent: nobody guesses', () => {
    const devices = [
      pve('h1', 'Atlas', 'Node'),
      pve('h2', 'Boreas', 'Node'),
      pve('vm1', 'Web', 'VM'),
    ];
    const out = scanImport(statesOf(devices), registryOf(devices));
    expect(out.candidates.every((c) => !c.services)).toBe(true);
    expect(out.loose.map((l) => l.service.label)).toEqual(['Web']);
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

  it('a node only the virtualisation integration knows is offered unticked as "elsewhere"', () => {
    const [atlas] = scan([pve('host', 'Atlas', 'Node', 'office')]);
    expect(atlas.elsewhere).toBe(true);
  });

  it('a nameless client device (a UniFi client seen by its MAC) is not offered', () => {
    const devices: Dev[] = [
      {
        id: 'c',
        name: '6772119a00b4122bd8bbae0526a4ec5f',
        maker: 'Proxmox Server Solutions GmbH',
        platform: 'unifi',
        rows: [diag('device_tracker.client_a')],
      },
    ];
    expect(scan(devices)).toEqual([]);
  });
});
