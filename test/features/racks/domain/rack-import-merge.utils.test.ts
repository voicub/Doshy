import { describe, expect, it } from 'vitest';
import { buildCandidates } from '@/features/racks/domain/rack-import.utils';
import { diag, r, registryOf, statesOf, type Dev } from './rack-import-lab-kit.fixture';

const dev = (over: Pick<Dev, 'id' | 'rows'> & Partial<Dev>): Dev => ({
  name: 'Gateway',
  platform: 'unifi',
  ...over,
});
const scan = (devices: Dev[]) => buildCandidates(statesOf(devices), registryOf(devices));

const GATEWAY = (id: string, maker: string, area?: string) =>
  dev({
    id,
    maker,
    model: 'UDM Pro',
    ...(area ? { area } : {}),
    rows: [diag(`device_tracker.${id}`), diag(`sensor.${id}_uptime`, 'Uptime')],
  });

describe('devices with the same name', () => {
  it('merge into one candidate when the maker family agrees (UniFi Network and UniFi Protect)', () => {
    const [one, ...rest] = scan([
      dev({
        id: 'net',
        maker: 'Ubiquiti Networks',
        model: 'UDMPRO',
        area: 'homelab',
        rows: [diag('device_tracker.udm'), diag('sensor.udm_uptime_2', 'Uptime')],
      }),
      dev({
        id: 'protect',
        maker: 'Ubiquiti',
        model: 'UDM Pro',
        area: 'homelab',
        rows: [diag('sensor.udm_storage_utilization', 'Storage utilization')],
      }),
    ]);
    expect(rest).toEqual([]);
    expect(one).toMatchObject({ kind: 'rg_router_1u', primary: 'device_tracker.udm' });
    expect([one.primary, ...one.extras]).toContain('sensor.udm_storage_utilization');
  });

  it('merge a device that has entities with one that has no maker or area (a coordinator and its tracker)', () => {
    const found = scan([
      dev({
        id: 'a',
        name: 'SLZB-06P10',
        maker: 'SMLIGHT',
        area: 'office',
        platform: 'smlight',
        rows: [diag('sensor.slzb_06p10_core_uptime', 'Core uptime')],
      }),
      dev({ id: 'b', name: 'SLZB-06P10', rows: [diag('device_tracker.slzb_06p10')] }),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].primary).toBe('device_tracker.slzb_06p10');
  });

  it('stay apart when the makers differ or the areas differ', () => {
    expect(
      scan([GATEWAY('x', 'Ubiquiti', 'homelab'), GATEWAY('y', 'MikroTik', 'homelab')]),
    ).toHaveLength(2);
    expect(
      scan([GATEWAY('x', 'Ubiquiti', 'homelab'), GATEWAY('y', 'Ubiquiti', 'office')]),
    ).toHaveLength(2);
  });
});

describe('copies of an entity (the same integration entered twice)', () => {
  const node = (suffix: string): Dev =>
    dev({
      id: `node${suffix}`,
      name: 'thor',
      model: 'Node',
      platform: 'proxmoxve',
      area: 'office',
      rows: [
        diag(`binary_sensor.thor_status${suffix}`, 'Status'),
        diag(`sensor.thor_cpu_usage${suffix}`, 'CPU usage'),
      ],
    });

  it('drop the second device and keep the one with the original ids', () => {
    const found = scan([node('_2'), node('')]);
    expect(found).toHaveLength(1);
    expect([found[0].primary, ...found[0].extras].every((id) => !id?.endsWith('_2'))).toBe(true);
  });

  it('are told from a second outlet by the name: "Plug 2" is a piece of its own', () => {
    const found = scan([
      dev({
        id: 'strip',
        name: 'Lab strip',
        area: 'homelab',
        platform: 'tasmota',
        rows: [
          r('switch.lab_strip', 'Lab strip'),
          r('switch.lab_strip_2', 'Outlet 2'),
          r('sensor.lab_strip_power', 'Power'),
        ],
      }),
    ]);
    expect(found).toHaveLength(1);
    expect([found[0].primary, ...found[0].extras, ...found[0].unlinked]).toContain(
      'switch.lab_strip_2',
    );
    expect(found[0]).toMatchObject({ kind: 'rg_pdu_1u_8', confidence: 'medium' });
  });
});
