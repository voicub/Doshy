// Synthetic entities for the doshy-services scenarios (scenarios/services.js): hosts, VMs, containers, apps, services and storage of a made-up homelab. Names are generic and every
// value is made up here; nothing comes from a real home. Entity ids start with svc_.

const DAY = 86400;
const ago = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();

/** [slug, friendly name, status state, cpu %, memory %, disk %, uptime seconds or null, update state or null] */
const GUESTS = {
  thor: [
    ['docker', 'Docker', 'on', 12, 41, 63, 13 * DAY, null],
    ['zoraxy', 'Zoraxy', 'on', 2, 18, 22, 2 * DAY + 3600, null],
    ['ha', 'Home Assistant', 'on', 9, 72, 48, 31 * DAY, 'on'],
    ['win', 'Windows 11', 'off', null, null, null, null, null],
  ],
  odin: [
    ['nasty', 'Nasty', 'on', 34, 91, 78, 'ts', null],
    ['pbs', 'Backup server', 'on', 3, 27, 55, 9 * DAY, 'off'],
    ['huginn', 'Huginn', 'unavailable', null, null, null, null, null],
  ],
};

/** the apps of the made-up NAS: [slug, name, status, update] */
const APPS = [
  ['plex', 'Plex', 'on', 'on'],
  ['sonarr', 'Sonarr', 'on', 'off'],
  ['radarr', 'Radarr', 'on', 'off'],
  ['jellyfin', 'Jellyfin', 'off', 'off'],
  ['nextcloud', 'Nextcloud', 'on', 'off'],
  ['immich', 'Immich', 'unavailable', 'unavailable'],
  ['grafana', 'Grafana', 'on', 'on'],
  ['paperless', 'Paperless', 'on', 'off'],
];
const NAS_SERVICES = [
  ['smb', 'SMB', 'on'],
  ['nfs', 'NFS', 'off'],
  ['ssh', 'SSH', 'on'],
  ['smart', 'S.M.A.R.T.', 'on'],
];

export function servicesFamilyStates(st) {
  const out = [];
  const pct = (id, name, v) =>
    v === null
      ? out.push(st(id, 'unavailable', { friendly_name: name, unit_of_measurement: '%' }))
      : out.push(
          st(id, v, { friendly_name: name, unit_of_measurement: '%', state_class: 'measurement' }),
        );
  for (const [host, list] of Object.entries(GUESTS))
    for (const [slug, name, status, cpu, mem, disk, up, upd] of list) {
      const id = `svc_${slug}`;
      out.push(
        st(`binary_sensor.${id}_status`, status, {
          friendly_name: `${name} status`,
          device_class: 'running',
        }),
      );
      pct(`sensor.${id}_cpu`, `${name} CPU usage`, cpu);
      pct(`sensor.${id}_memory`, `${name} memory usage`, mem);
      pct(`sensor.${id}_disk`, `${name} disk usage`, disk);
      if (up === 'ts')
        out.push(
          st(`sensor.${id}_uptime`, ago(5 * DAY + 7200), {
            friendly_name: `${name} uptime`,
            device_class: 'timestamp',
          }),
        );
      else if (up === null)
        out.push(
          st(`sensor.${id}_uptime`, 'unavailable', {
            friendly_name: `${name} uptime`,
            device_class: 'duration',
            unit_of_measurement: 's',
          }),
        );
      else
        out.push(
          st(`sensor.${id}_uptime`, up, {
            friendly_name: `${name} uptime`,
            device_class: 'duration',
            unit_of_measurement: 's',
          }),
        );
      if (upd) out.push(st(`update.${id}`, upd, { friendly_name: `${name} update` }));
    }
  out.push(
    st('binary_sensor.svc_host_thor_status', 'on', {
      friendly_name: 'Thor status',
      device_class: 'running',
    }),
  );
  out.push(
    st('binary_sensor.svc_host_odin_status', 'on', {
      friendly_name: 'Odin status',
      device_class: 'running',
    }),
  );
  for (const [slug, name, status, update] of APPS) {
    out.push(st(`binary_sensor.svc_app_${slug}`, status, { friendly_name: name }));
    out.push(st(`update.svc_app_${slug}`, update, { friendly_name: `${name} update` }));
  }
  for (const [slug, name, status] of NAS_SERVICES)
    out.push(st(`binary_sensor.svc_nas_${slug}`, status, { friendly_name: name }));
  out.push(st('binary_sensor.svc_storage_local', 'on', { friendly_name: 'local storage' }));
  pct('sensor.svc_storage_local_disk', 'local storage usage', 82);
  out.push(st('binary_sensor.svc_storage_pbs', 'on', { friendly_name: 'backup storage' }));
  pct('sensor.svc_storage_pbs_disk', 'backup storage usage', 41);
  // a status that is a plain text sensor, an update entity used as the status, and a problem sensor
  out.push(st('sensor.svc_vm_state', 'running', { friendly_name: 'Lab VM state' }));
  out.push(st('sensor.svc_vm_paused', 'paused', { friendly_name: 'Paused VM state' }));
  out.push(st('update.svc_firmware', 'on', { friendly_name: 'Switch firmware' }));
  out.push(
    st('binary_sensor.svc_raid_problem', 'on', {
      friendly_name: 'RAID health',
      device_class: 'problem',
    }),
  );
  // many small services for the long list scenario
  for (let i = 1; i <= 24; i++)
    out.push(
      st(`binary_sensor.svc_many_${i}`, i % 7 === 0 ? 'off' : 'on', {
        friendly_name: `Service number ${i}`,
      }),
    );
  return out;
}
