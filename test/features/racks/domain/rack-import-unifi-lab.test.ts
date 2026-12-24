// The owner's rack: a UniFi 24 port PoE switch, a Dream Machine Pro, the Zigbee coordinator, a Proxmox server, a UPS and the rack light. The home is synthetic (the registry rows and
// ids of the integrations, invented states); the wizard must propose exactly these six things, once each, correctly sized, named and linked. Same home, three ways Home
// Assistant can answer: the full registry, the area-only registry of a token that is not an admin, and no registry at all.
import { describe, expect, it } from 'vitest';
import type { Plan } from '@/features/plans/domain/plan.model';
import { lightOffer } from '@/features/racks/domain/rack-import-light.utils';
import { applyImport, previewImport } from '@/features/racks/domain/rack-import-preview.utils';
import { defaultPicks, placeOrder } from '@/features/racks/domain/rack-import-view.utils';
import { buildCandidates, type ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { mountedIn } from '@/features/racks/domain/rack-ops.utils';
import { emptyPlan, rackItem } from './rack-core.fixture';
import {
  TEMPLATE_REGISTRY,
  UNIFI_LAB_REGISTRY,
  UNIFI_LAB_STATES,
} from './rack-import-unifi-lab.fixture';

const UPS_STEM = 'airnovax_smart_ups_1500_fw_653_18_i_usb_fw_7_3';
/** What the wizard offers ticked, by what it is: [name, kind, U, primary, extras]. */
const SIX = [
  [
    'Dream Machine Pro',
    'rg_router_1u',
    1,
    'device_tracker.dream_machine_professional',
    [
      'sensor.dream_machine_professional_cpu_utilization_2',
      'sensor.dream_machine_professional_memory_utilization_2',
      'sensor.dream_machine_professional_storage_utilization',
      'sensor.dream_machine_professional_uptime',
    ],
  ],
  [
    'USW-24-PoE',
    'rg_switch_24_poe',
    1,
    'device_tracker.usw_24_poe',
    [
      'sensor.usw_24_poe_cpu_utilization',
      'sensor.usw_24_poe_memory_utilization',
      'sensor.usw_24_poe_uptime',
    ],
  ],
  [
    'Zigbee coordinator',
    'rg_ap_tray_1u',
    1,
    'device_tracker.slzb_06p10',
    [
      'sensor.slzb_06p10_core_chip_temp',
      'sensor.slzb_06p10_ram_usage',
      'sensor.slzb_06p10_core_uptime',
      'binary_sensor.slzb_06p10_ethernet',
    ],
  ],
  [
    'Thor',
    'rg_server_2u',
    2,
    'binary_sensor.thor_status',
    [
      'sensor.thor_cpu_usage',
      'sensor.thor_memory_usage_percentage',
      'sensor.thor_disk_usage',
      'sensor.thor_uptime',
    ],
  ],
  ['Smart-UPS 1500', 'rg_ups_2u', 2, `sensor.${UPS_STEM}_state`, [`sensor.${UPS_STEM}_level`]],
] as const;

/** The things of the home that are NOT rack equipment, by a word of their entity ids. */
const NOT_EQUIPMENT = [
  'front_',
  'housey',
  'unifi_network',
  'zigbee2mqtt',
  'house_power',
  'pixel',
  'voicus_laptop',
  'nasty',
  'ha_thor',
  'rack_light',
];

const rack = (): Plan =>
  syncMounts(
    emptyPlan([rackItem('r', 'rk_cab_42u_800x1000', 2, 3, 0, { gear: { label: 'Main' } })]),
  );
const states = Object.fromEntries(UNIFI_LAB_STATES.map((s) => [s.entity_id, s]));

describe.each([
  ['the full registry', UNIFI_LAB_REGISTRY],
  ['an area-only registry (no admin token)', TEMPLATE_REGISTRY],
  ['no registry', undefined],
])('the UniFi home lab with %s', (_title, registry) => {
  const found = buildCandidates(UNIFI_LAB_STATES, registry);
  const picks = defaultPicks(found);
  const hasDevices = !!registry?.devices.length;
  // Without the device registry the phone app's name ("AIRNOVAX") still leads the UPS name: nothing says it is the phone's. The owner renames it in the row.
  const nameOf = (c: ImportCandidate): string =>
    hasDevices ? c.name : c.name.replace(/^AIRNOVAX /, '');
  const ticked = (): ImportCandidate[] => found.filter((c) => picks[c.key]?.on);

  it.each(SIX)(
    'proposes %s as %s, %iU, linked to its status and readings',
    (name, kind, u, primary, extras) => {
      const c = ticked().find((x) => nameOf(x) === name);
      expect(c, name).toBeDefined();
      expect(c).toMatchObject({ kind, u, width: '19', primary, extras });
      expect(ticked().filter((x) => nameOf(x) === name)).toHaveLength(1);
    },
  );

  it('ticks these five and nothing else, and offers no virtual machine, camera, bridge, meter or phone', () => {
    expect(ticked().map(nameOf).sort()).toEqual(SIX.map((s) => s[0]).sort());
    const every = found.flatMap((c) => [c.primary, ...c.extras, ...c.unlinked]);
    for (const word of NOT_EQUIPMENT)
      expect(
        every.filter((id) => id?.includes(word)),
        word,
      ).toEqual([]);
  });

  it('keeps an access point and a single smart plug as guesses nobody ticked', () => {
    const rest = found.filter((c) => !ticked().includes(c));
    expect(rest.every((c) => c.confidence === 'low')).toBe(true);
  });

  it('folds the copies of the Proxmox host and its Dell tracker into ONE Thor that runs its VMs as services', () => {
    const thor = ticked().find((c) => nameOf(c) === 'Thor');
    const ids = [thor?.primary, ...(thor?.extras ?? []), ...(thor?.unlinked ?? [])];
    expect(ids.filter((id) => id?.endsWith('_2'))).toEqual([]);
    expect(ids).toContain('device_tracker.ubuntu_server');
    expect(thor?.services?.map((s) => s.label)).toEqual(['ha.thor.housey.ro', 'Nasty']);
  });

  it('suggests the rack light for the rack, not as equipment', () => {
    expect(lightOffer(rack(), 'r', states, registry)).toEqual({
      entity: 'light.rack_light',
      name: 'Rack light',
    });
  });

  it('places the gateway on top, the switch, the tray and the server below it, and the UPS at the bottom', () => {
    const plan = rack();
    const order = placeOrder(found, picks, 'top', []);
    const { lines, skipped } = previewImport(plan, 'r', found, picks, order);
    expect(skipped).toEqual([]);
    const short = (label: string | undefined): string | undefined =>
      hasDevices ? label : label?.replace(/^AIRNOVAX /, '');
    const at = Object.fromEntries(lines.map((l) => [short(l.label), l.range]));
    expect(at).toEqual({
      'Dream Machine Pro': 'U42',
      'USW-24-PoE': 'U41',
      'Zigbee coordinator': 'U40',
      Thor: 'U38 to 39',
      'Smart-UPS 1500': 'U1 to 2',
    });
    const done = applyImport(plan, 'r', lines);
    expect(done.left).toBe(0);
    const mounts = mountedIn(done.plan, 'r').map((i) => [short(i.gear?.label), i.mount?.u]);
    expect(Object.fromEntries(mounts)).toEqual({
      'Dream Machine Pro': 42,
      'USW-24-PoE': 41,
      'Zigbee coordinator': 40,
      Thor: 38,
      'Smart-UPS 1500': 1,
    });
  });
});
