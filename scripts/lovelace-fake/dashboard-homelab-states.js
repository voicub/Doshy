// SYNTHETIC states for the Homelab view (servers, guests, TrueNAS, network gear, Zigbee, UPS): a reading of a kind of device gets a plausible invented value. The ids come from the
// generated dashboard, so these rules match the shapes Proxmox, TrueNAS, UniFi and SLZB ids have. A few services are stopped on purpose, so the page shows what a problem looks like.
const STOPPED = /windows_11_status|truenas_services_ftp|truenas_services_snmp/;
const ALWAYS_ON =
  /_status$|truenas_apps_|truenas_services_|_healthy$|_storage_active$|connection_state$|_ethernet$|_internet$/;
const QUIET = /_wi_fi$|_vpn$|critical_alerts$|reboot_required$|backup_status$/;

const num = (v, unit, extra = {}) => [String(v), { unit_of_measurement: unit, ...extra }];

/** `[state, attributes]` for an id of the homelab, or null when it is not one. `u` is { hash, between, iso }. */
export function homelabState(id, e, u) {
  const o = e.object;
  const at = (lo, hi, salt) => u.between(id, lo, hi, salt);
  if (e.domain === 'binary_sensor') {
    // the class decides how Home Assistant words a state: a problem sensor is off when all is well
    const cls = /backup_status|critical_alerts|reboot_required/.test(o)
      ? 'problem'
      : /_status$|truenas_(apps|services)_/.test(o)
        ? 'running'
        : /ethernet|internet|_wi_fi|_vpn|connection_state/.test(o)
          ? 'connectivity'
          : '';
    const attrs = cls ? { device_class: cls } : {};
    if (STOPPED.test(o) || QUIET.test(o)) return ['off', attrs];
    if (ALWAYS_ON.test(o)) return ['on', attrs];
    return null;
  }
  if (e.domain !== 'sensor') return null;
  if (/(cpu_usage|cpu_utilization|_load)/.test(o)) return num(at(3, 64, 1).toFixed(1), '%');
  if (/(memory_usage_percentage|memory_utilization)/.test(o))
    return num(at(28, 83, 2).toFixed(1), '%');
  if (/storage_usage_percentage|storage_utilization/.test(o))
    return num(at(22, 71, 3).toFixed(1), '%');
  if (/_uptime/.test(o)) return [u.iso(at(2, 90, 4) * 86400e3), { device_class: 'timestamp' }];
  if (/last_backup|last_successful|last_scrub/.test(o))
    return [u.iso(at(2, 30, 5) * 3600e3), { device_class: 'timestamp' }];
  if (/next_scheduled/.test(o))
    return [u.iso(-at(2, 20, 5) * 3600e3), { device_class: 'timestamp' }];
  if (/truenas_disks_/.test(o))
    return num(at(31, 44, 6).toFixed(0), '°C', { device_class: 'temperature' });
  if (/chip_temp/.test(o))
    return num(at(44, 62, 7).toFixed(0), '°C', { device_class: 'temperature' });
  if (/truenas_system_temperature/.test(o))
    return num(at(36, 48, 7).toFixed(0), '°C', { device_class: 'temperature' });
  if (/truenas_datasets_|_free$/.test(o))
    return num(at(20, 900, 8).toFixed(0), 'GB', { device_class: 'data_size' });
  if (/truenas_system_alerts/.test(o)) return ['0', {}];
  if (/(dream_machine|usw_24|u6).*_state$/.test(o)) return ['connected', { device_class: 'enum' }];
  if (/(housey|unifi_identity).*clients|^housey/.test(o))
    return num(Math.round(at(3, 40, 9)), 'clients');
  if (/ups.*level/.test(o))
    return num(Math.round(at(84, 100, 10)), '%', { device_class: 'battery' });
  if (/ups.*state/.test(o)) return ['Charged', {}];
  return null;
}
