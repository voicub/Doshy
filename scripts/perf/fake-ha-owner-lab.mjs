// SYNTHETIC copy of a real Proxmox and TrueNAS homelab for the fake Home Assistant (`node scripts/perf/fake-ha.mjs --owner-lab`): the UniFi lab (switch, Dream Machine Pro, coordinator, UPS
// sensors, rack light) PLUS two Proxmox nodes (thor in the rack as a Dell mini PC, odin elsewhere) both entered twice (`_2` copies), their guests with the parent node (`via_device_id`),
// the storages, a TrueNAS in the virtual machine Nasty (System, Datasets, Disks, Services, Apps) and UniFi clients named by nothing but a device id. Names only; one container is
// stopped and one app is down on purpose, for trying the Services of the Rack Manager (docs/rack-manager.md, "Example: Proxmox and TrueNAS").
import { DEVICES, addDevices, area } from './fake-ha-unifi-lab.mjs';

const e = (id, name = null, category = null) => ({ id, name, category, off: false });
const diag = (id, name) => e(id, name, 'diagnostic');
const cfg = (id, name) => e(id, name, 'config');
const copy = (rows, n) => rows.map((r) => ({ ...r, id: `${r.id}${n}` }));
const PVE = { platform: 'proxmoxve', area: 'office' };

const node = (n) => [
  diag(`binary_sensor.${n}_status`, 'Status'),
  cfg(`button.${n}_start_all`, 'Start all'),
  cfg(`button.${n}_stop_all`, 'Stop all'),
  diag(`sensor.${n}_cpu_usage`, 'CPU usage'),
  diag(`sensor.${n}_memory_usage_percentage`, 'Memory usage percentage'),
  diag(`sensor.${n}_disk_usage`, 'Disk usage'),
  diag(`sensor.${n}_uptime`, 'Uptime'),
  e(`sensor.${n}_status`, 'Status'),
];
const guest = (s) => [
  diag(`binary_sensor.${s}_status`, 'Status'),
  cfg(`button.${s}_start`, 'Start'),
  cfg(`button.${s}_stop`, 'Stop'),
  cfg(`button.${s}_create_snapshot`, 'Create snapshot'),
  diag(`sensor.${s}_cpu_usage`, 'CPU usage'),
  diag(`sensor.${s}_memory_usage_percentage`, 'Memory usage percentage'),
  diag(`sensor.${s}_disk_usage`, 'Disk usage'),
  diag(`sensor.${s}_uptime`, 'Uptime'),
  e(`sensor.${s}_status`, 'Status'),
];
const GUESTS = [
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
const APPS = [
  'sonarr',
  'radarr',
  'plex',
  'immich',
  'nextcloud',
  'portainer',
  'qbittorrent',
  'prowlarr',
  'seerr',
  'scrutiny',
  'onlyoffice-document-server',
];
const SERVICES = ['cifs', 'nfs', 'ssh', 'smb', 'ftp', 'snmp'];
const slug = (s) => s.replace(/-/g, '_');
const tn = (id, name, rows) => ({
  id: `tn_${id}`,
  name,
  model: 'Standard PC (i440FX + PIIX, 1996)',
  platform: 'truenas_link',
  area: 'homelab',
  rows,
});

const proxmox = () => [
  ...['', '_2'].flatMap((c) => [
    {
      id: `thor${c}`,
      name: 'thor',
      model: 'Node',
      ...PVE,
      rows: c ? copy(node('thor'), c) : node('thor'),
    },
    {
      id: `odin${c}`,
      name: 'odin',
      model: 'Node',
      ...PVE,
      rows: c ? copy(node('odin'), c) : node('odin'),
    },
  ]),
  ...GUESTS.flatMap(([name, stem, model, host]) =>
    ['', '_2'].map((c) => ({
      id: `g_${stem}${c}`,
      name,
      model,
      ...PVE,
      via: `${host}${c}`,
      rows: c ? copy(guest(stem), c) : guest(stem),
    })),
  ),
];

const truenas = () => [
  tn('system', 'System', [
    diag('sensor.truenas_system_cpu_usage', 'CPU usage'),
    diag('sensor.truenas_system_memory_usage', 'Memory usage'),
    diag('sensor.truenas_system_uptime', 'Uptime'),
    e('binary_sensor.truenas_system_vault_healthy', 'Vault healthy'),
  ]),
  tn('datasets', 'Datasets', [diag('sensor.truenas_datasets_vault_used', 'Vault used')]),
  tn(
    'services',
    'Services',
    SERVICES.map((n) => e(`binary_sensor.truenas_services_${n}`, n)),
  ),
  tn(
    'apps',
    'Apps',
    APPS.map((n) => e(`binary_sensor.truenas_apps_${slug(n)}`, n)),
  ),
];

const clients = () =>
  ['6772119a00b4122bd8bbae0526a4ec5f', 'b574c01ccc44f50c672362dc6b3ff64d'].map((id, k) => ({
    id: `client_${k}`,
    name: id,
    maker: 'Proxmox Server Solutions GmbH',
    platform: 'unifi',
    rows: [diag(`device_tracker.client_${k}`, null)],
  }));

/** One container is stopped and one app is down: the amber LED and the Stopped word have something to show. */
const DOWN = { 'binary_sensor.zoraxy_status': 'off', 'binary_sensor.truenas_apps_seerr': 'off' };

/** Adds the owner-like homelab to a fake home. */
export function addOwnerLab(home) {
  area('homelab', 'Homelab', home);
  area('office', 'Office', home);
  const state = { ...DOWN };
  for (const d of [...proxmox(), ...truenas()])
    for (const r of d.rows)
      if (r.id.startsWith('binary_sensor.') && !state[r.id]) state[r.id] = 'on';
  addDevices(
    home,
    [
      ...DEVICES.filter((d) => d.platform !== 'proxmoxve'),
      ...proxmox(),
      ...truenas(),
      ...clients(),
    ],
    state,
  );
}
