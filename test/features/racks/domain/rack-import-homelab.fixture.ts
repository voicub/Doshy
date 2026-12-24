// A SYNTHETIC copy of the owner's home rack as Home Assistant describes it (ids, names, models, platforms and parent devices as the integrations create them; every state value is
// invented): a UniFi switch and Dream Machine Pro, the SLZB coordinator, the UPS that only exists as phone app sensors and the rack light (from the UniFi lab fixture), two Proxmox
// nodes (thor, which sits in the rack as a Dell mini PC, and odin, which does not), both config entries of the integration listing the whole cluster (every device twice, the
// second copy with `_2` ids), the guests with the node that runs them, the storages (listed under a different node by each entry), a TrueNAS in the virtual machine Nasty
// (five devices: System, Datasets, Disks, Services, Apps) and UniFi clients named by nothing but their device id.
import {
  cfg,
  diag,
  r,
  registryOf,
  sfx,
  statesOf,
  type Dev,
  type Row,
} from './rack-import-lab-kit.fixture';
import { CORE } from './rack-import-unifi-lab.fixture';

const nodeRows = (n: string): Row[] => [
  diag(`binary_sensor.${n}_status`, 'Status'),
  cfg(`button.${n}_restart`, 'Restart'),
  cfg(`button.${n}_shut_down`, 'Shut down'),
  cfg(`button.${n}_start_all`, 'Start all'),
  cfg(`button.${n}_stop_all`, 'Stop all'),
  diag(`sensor.${n}_cpu_usage`, 'CPU usage'),
  diag(`sensor.${n}_max_cpu`, 'Max CPU'),
  diag(`sensor.${n}_memory_usage_percentage`, 'Memory usage percentage'),
  diag(`sensor.${n}_disk_usage`, 'Disk usage'),
  diag(`sensor.${n}_uptime`, 'Uptime'),
  r(`sensor.${n}_status`, 'Status'),
];
const guestRows = (stem: string): Row[] => [
  diag(`binary_sensor.${stem}_status`, 'Status'),
  cfg(`button.${stem}_start`, 'Start'),
  cfg(`button.${stem}_stop`, 'Stop'),
  cfg(`button.${stem}_reboot`, 'Reboot'),
  cfg(`button.${stem}_create_snapshot`, 'Create snapshot'),
  diag(`sensor.${stem}_max_cpu`, 'Max CPU'),
  diag(`sensor.${stem}_cpu_usage`, 'CPU usage'),
  diag(`sensor.${stem}_memory_usage`, 'Memory usage'),
  diag(`sensor.${stem}_memory_usage_percentage`, 'Memory usage percentage'),
  diag(`sensor.${stem}_uptime`, 'Uptime'),
  diag(`sensor.${stem}_disk_usage`, 'Disk usage'),
  diag(`sensor.${stem}_network_input`, 'Network input'),
  r(`sensor.${stem}_status`, 'Status'),
];
const storageRows = (stem: string): Row[] => [
  diag(`binary_sensor.storage_${stem}_storage_active`, 'Storage active'),
  diag(`sensor.storage_${stem}_disk_usage`, 'Disk usage'),
];

const PVE = { platform: 'proxmoxve', area: 'office' } as const;
const node = (id: string, name: string, copy: string): Dev => ({
  id: `${id}${copy}`,
  name,
  model: 'Node',
  ...PVE,
  rows: copy ? sfx(nodeRows(name), '_2') : nodeRows(name),
});

/** [device name, entity stem, model, node that runs it]. */
const GUESTS: readonly (readonly [string, string, 'VM' | 'Container', 'thor' | 'odin'])[] = [
  ['docker', 'docker', 'Container', 'thor'],
  ['zoraxy', 'zoraxy', 'Container', 'thor'],
  ['njord.housey.ro', 'njord_housey_ro', 'Container', 'thor'],
  ['ha.thor.housey.ro', 'ha_thor_housey_ro', 'VM', 'thor'],
  ['Nasty', 'nasty', 'VM', 'odin'],
  ['windows-11', 'windows_11', 'VM', 'odin'],
  ['PBS', 'pbs', 'VM', 'odin'],
  ['huginn', 'huginn', 'Container', 'odin'],
  ['paperclip', 'paperclip', 'Container', 'odin'],
];

const guests = (): Dev[] =>
  GUESTS.flatMap(([name, stem, model, host]) =>
    ['', '_2'].map((copy) => ({
      id: `g_${stem}${copy}`,
      name,
      model,
      ...PVE,
      via: `d_${host}${copy}`,
      rows: copy ? sfx(guestRows(stem), copy) : guestRows(stem),
    })),
  );

/** Each config entry lists every storage under another node: the two copies do not agree. */
const storages = (): Dev[] =>
  [
    ['Storage (local)', 'local'],
    ['Storage (local-lvm)', 'local_lvm'],
  ].flatMap(([name, stem]) =>
    ['', '_2'].map((copy, k) => ({
      id: `s_${stem}${copy}`,
      name,
      model: 'Storage',
      ...PVE,
      via: k ? 'd_odin' : 'd_thor',
      rows: copy ? sfx(storageRows(stem), copy) : storageRows(stem),
    })),
  );

const NAS = 'Standard PC (i440FX + PIIX, 1996)';
const tn = (id: string, name: string, rows: Row[]): Dev => ({
  id,
  name,
  model: NAS,
  platform: 'truenas_link',
  area: 'homelab',
  rows,
});
export const APPS = [
  'sonarr',
  'scrutiny',
  'radarr',
  'portainer',
  'plex',
  'onlyoffice-document-server',
  'nextcloud',
  'immich',
  'seerr',
  'qbittorrent',
  'prowlarr',
] as const;
export const NAS_SERVICES = [
  'cifs',
  'ftp',
  'iscsitarget',
  'nfs',
  'snmp',
  'ssh',
  'ups',
  'nvmet',
] as const;
const slug = (s: string): string => s.replace(/-/g, '_');

const truenas = (): Dev[] => [
  tn('t_system', 'System', [
    r('sensor.truenas_system_cpu_usage', 'CPU usage', 'diagnostic'),
    r('sensor.truenas_system_memory_usage', 'Memory usage', 'diagnostic'),
    r('sensor.truenas_system_temperature', 'Temperature', 'diagnostic'),
    r('sensor.truenas_system_uptime', 'Uptime', 'diagnostic'),
    r('binary_sensor.truenas_system_vault_healthy', 'Vault healthy'),
    r('binary_sensor.truenas_system_critical_alerts', 'Critical alerts'),
    cfg('update.truenas_system', 'Update'),
  ]),
  tn('t_datasets', 'Datasets', [
    r('sensor.truenas_datasets_vault_used', 'Vault used', 'diagnostic'),
  ]),
  tn('t_disks', 'Disks', [
    r('sensor.truenas_disks_sda_temperature', 'sda temperature', 'diagnostic'),
  ]),
  tn(
    't_services',
    'Services',
    NAS_SERVICES.map((n) => r(`binary_sensor.truenas_services_${n}`, n)),
  ),
  tn('t_apps', 'Apps', [
    ...APPS.map((n) => r(`binary_sensor.truenas_apps_${slug(n)}`, n)),
    ...APPS.map((n) => cfg(`update.truenas_apps_${slug(n)}`, n)),
  ]),
];

/** UniFi clients (guests seen by their MAC) have no name but their device id. */
const clients = (): Dev[] =>
  ['6772119a00b4122bd8bbae0526a4ec5f', 'b574c01ccc44f50c672362dc6b3ff64d'].map((id, k) => ({
    id,
    name: id,
    maker: 'Proxmox Server Solutions GmbH',
    platform: 'unifi',
    rows: [diag(`device_tracker.client_${k}`)],
  }));

const DEVICES: Dev[] = [
  ...CORE.filter((d) => d.platform !== 'proxmoxve'),
  ...['', '_2'].flatMap((copy) => [node('d_thor', 'thor', copy), node('d_odin', 'odin', copy)]),
  ...guests(),
  ...storages(),
  ...truenas(),
  ...clients(),
];

export const HOMELAB_REGISTRY = registryOf(DEVICES);
export const HOMELAB_STATES = statesOf(DEVICES);
