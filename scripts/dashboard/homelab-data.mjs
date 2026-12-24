// The homelab as the Homelab view sees it, found by what the registry holds (platform and device of each entity), never by a list of ids: Proxmox nodes, guests and storages (the
// same device appears once per config entry, a twin set with `_2` ids: one set is used), the TrueNAS link integration, UniFi network gear, a SLZB Zigbee coordinator and the Zigbee2MQTT
// bridge, the rack light and an UPS when there is one, backups. Pure: entries (model.mjs, with `platform` and `deviceId`) and the device registry in, plain data out. The explicit
// override map is `homelab` in dashboard.config.json (docs/lovelace-dashboard.md).
//
// Safety: only readings and statuses are picked here. A `button`, `switch`, `select` or `number` of any of these integrations (Proxmox start and stop, TrueNAS actions) is never picked.

const SAFE = new Set(['sensor', 'binary_sensor', 'update', 'light']);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const lc = (s) => String(s ?? '').toLowerCase();
const rankOf = (id) => {
  const m = /_(\d+)$/.exec(id);
  return m ? Number(m[1]) : 1;
};
const byId = (a, b) => a.id.localeCompare(b.id);

/** The first entry of a pool of one domain whose name matches (and, when given, has this device class). */
const pick = (pool, domain, re, cls) =>
  pool.find((e) => e.domain === domain && re.test(e.name) && (!cls || e.device_class === cls))
    ?.id ?? null;

/** Dedupe a pool of twin entities (the same reading of the same device under two config entries): per domain and name the lowest suffix wins. `losers` are the ids left out. */
function dedupe(pool) {
  const best = new Map();
  for (const e of pool) {
    const key = `${e.domain}|${e.name}`;
    const cur = best.get(key);
    if (!cur || rankOf(e.id) < rankOf(cur.id) || (rankOf(e.id) === rankOf(cur.id) && e.id < cur.id))
      best.set(key, e);
  }
  const keep = [...best.values()];
  const kept = new Set(keep.map((e) => e.id));
  return { keep, losers: pool.filter((e) => !kept.has(e.id)).map((e) => e.id) };
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);

/** The part of a friendly name after its device's name ("Apps sonarr" is "sonarr"). */
const after = (name, prefix) => {
  const p = new RegExp(`^${escape(prefix)}\\s+`, 'i');
  return name.replace(p, '').trim();
};
const label = (raw) => cap(raw.replaceAll('-', ' ').replaceAll('_', ' '));

const MAX_DATASET_DEPTH = 2;
const TRUENAS_SERVICES = {
  cifs: 'SMB',
  nfs: 'NFS',
  ssh: 'SSH',
  ftp: 'FTP',
  snmp: 'SNMP',
  iscsitarget: 'iSCSI',
  nvmet: 'NVMe over fabrics',
  ups: 'UPS service',
  smartd: 'SMART',
  s3: 'S3',
};

/** Proxmox: nodes, guests (vm, container) and storages, one set of entities per device (twins removed), the host of every guest from the registry's `via_device_id`. */
function proxmox(entries, devices, cfg) {
  const groups = new Map();
  for (const e of entries) {
    if (e.platform !== 'proxmoxve' || !e.deviceId) continue;
    const d = devices.get(e.deviceId);
    if (!d || d.disabled) continue;
    const key = `${lc(d.name)}|${lc(d.model)}`;
    const g = groups.get(key) ?? { name: d.name, kind: lc(d.model), pool: [], vias: new Set() };
    g.pool.push(e);
    g.vias.add(lc(devices.get(d.viaDeviceId)?.name) || '');
    groups.set(key, g);
  }
  const twins = [];
  const owned = [];
  const out = { nodes: [], guests: [], storages: [] };
  for (const g of groups.values()) {
    const { keep, losers } = dedupe(g.pool);
    twins.push(...losers);
    owned.push(...keep.map((e) => e.id));
    const status = pick(keep, 'binary_sensor', /status$/i, 'running');
    const common = {
      name: g.name,
      status,
      update: keep.find((e) => e.domain === 'update')?.id ?? null,
    };
    if (g.kind === 'node')
      out.nodes.push({
        ...common,
        key: lc(g.name),
        cpu: pick(keep, 'sensor', /(^|\s)cpu usage$/i),
        memory: pick(keep, 'sensor', /memory usage percentage$/i),
        disk: pick(keep, 'sensor', /(^|\s)disk usage$/i),
        uptime: keep.find((e) => e.domain === 'sensor' && e.device_class === 'uptime')?.id ?? null,
        backupStatus: pick(keep, 'binary_sensor', /backup status$/i),
        lastBackup: pick(keep, 'sensor', /last backup$/i, 'timestamp'),
      });
    else if (g.kind === 'vm' || g.kind === 'container') {
      const via = g.vias.size === 1 ? [...g.vias][0] : '';
      out.guests.push({
        ...common,
        kind: g.kind,
        host: cfg.guestHost?.[g.name] ?? (via || null),
        cpu: pick(keep, 'sensor', /(^|\s)cpu usage$/i),
        memory: pick(keep, 'sensor', /memory usage percentage$/i),
        uptime: keep.find((e) => e.domain === 'sensor' && e.device_class === 'uptime')?.id ?? null,
      });
    } else if (g.kind === 'storage')
      out.storages.push({
        name: g.name,
        status: pick(keep, 'binary_sensor', /storage active$/i),
        usage: pick(keep, 'sensor', /storage usage percentage$/i),
      });
  }
  const order = (a, b) => a.name.localeCompare(b.name);
  out.nodes.sort(order);
  out.guests.sort(order);
  out.storages.sort(order);
  return { ...out, twins, owned };
}

/** TrueNAS link: system readings, pools, datasets, disks, services and apps (with their update entity). */
function truenas(entries, devices, cfg) {
  const mine = entries.filter((e) => e.platform === 'truenas_link' && e.deviceId);
  if (!mine.length) return null;
  const of = (name) => mine.filter((e) => lc(devices.get(e.deviceId)?.name) === name);
  const system = of('system');
  const strip = (e, prefix) => ({ id: e.id, name: after(e.name, prefix) });
  const pools = system
    .filter((e) => e.domain === 'binary_sensor' && /healthy$/i.test(e.name))
    .map((e) => {
      const pool = after(e.name, 'system').replace(/\s+healthy$/i, '');
      const find = (domain, re) =>
        system.find((s) => s.domain === domain && re.test(after(s.name, 'system')))?.id ?? null;
      const esc = escape(pool);
      return {
        name: pool,
        healthy: e.id,
        free: find('sensor', new RegExp(`^${esc} free$`, 'i')),
        errors: find('sensor', new RegExp(`^${esc} errors$`, 'i')),
        lastScrub: find('sensor', new RegExp(`^${esc} last scrub$`, 'i')),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const apps = of('apps');
  return {
    name: cfg.truenas?.name ?? 'TrueNAS',
    system: {
      cpu: pick(system, 'sensor', /cpu usage$/i),
      memory: pick(system, 'sensor', /memory usage$/i),
      temperature:
        system.find((e) => e.domain === 'sensor' && e.device_class === 'temperature')?.id ?? null,
      uptime: pick(system, 'sensor', /uptime$/i),
      alerts: pick(system, 'sensor', /alerts$/i),
      criticalAlerts: pick(system, 'binary_sensor', /critical alerts$/i),
      rebootRequired: pick(system, 'binary_sensor', /reboot required$/i),
      update: system.find((e) => e.domain === 'update')?.id ?? null,
      rx: system.find((e) => e.domain === 'sensor' && /rx$/i.test(e.name))?.id ?? null,
      tx: system.find((e) => e.domain === 'sensor' && /tx$/i.test(e.name))?.id ?? null,
    },
    pools,
    // a pool and its folders ("Vault", "Vault/configs"), not every folder inside a folder
    datasets: of('datasets')
      .filter(
        (e) =>
          e.domain === 'sensor' && after(e.name, 'datasets').split('/').length <= MAX_DATASET_DEPTH,
      )
      .map((e) => strip(e, 'datasets'))
      .sort((a, b) => a.name.localeCompare(b.name)),
    disks: of('disks')
      .filter((e) => e.domain === 'sensor' && e.device_class === 'temperature')
      .map((e) => strip(e, 'disks'))
      .sort((a, b) => a.name.localeCompare(b.name)),
    services: of('services')
      .filter((e) => e.domain === 'binary_sensor')
      .map((e) => {
        const raw = after(e.name, 'services');
        return { id: e.id, name: TRUENAS_SERVICES[lc(raw)] ?? label(raw) };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    apps: apps
      .filter((e) => e.domain === 'binary_sensor')
      .map((e) => {
        const raw = after(e.name, 'apps');
        const update = apps.find(
          (u) => u.domain === 'update' && lc(after(u.name, 'apps')) === lc(raw),
        );
        return { id: e.id, name: label(raw), update: update?.id ?? null };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    owned: mine.map((e) => e.id),
  };
}

/** UniFi network gear (a device with a CPU or state sensor or a firmware update, not a client), and the WAN and WLAN readings. */
function network(entries, devices) {
  const uni = entries.filter((e) => e.platform === 'unifi' && e.deviceId);
  const byDevice = new Map();
  for (const e of uni) byDevice.set(e.deviceId, [...(byDevice.get(e.deviceId) ?? []), e]);
  const gear = new Map();
  for (const [id, pool] of byDevice) {
    const d = devices.get(id);
    const state = pool.find((e) => e.domain === 'sensor' && /state$/i.test(e.name));
    const cpu = pool.find((e) => e.domain === 'sensor' && /cpu utilization$/i.test(e.name));
    if (!d || (!state && !cpu)) continue;
    const key = lc(d.name);
    const have = gear.get(key);
    const row = {
      name: d.name,
      state: state?.id ?? null,
      cpu: cpu?.id ?? null,
      memory: pick(pool, 'sensor', /memory utilization$/i),
      uptime: pool.find((e) => e.domain === 'sensor' && e.device_class === 'uptime')?.id ?? null,
      update: pool.find((e) => e.domain === 'update')?.id ?? null,
      owned: pool.map((e) => e.id),
    };
    // the same box twice (a duplicate device): keep the one with more readings
    if (
      !have ||
      Object.values(row).filter(Boolean).length > Object.values(have).filter(Boolean).length
    )
      gear.set(key, row);
  }
  // the readings of the WAN and of every WLAN ("Housey clients"); the same reading often exists twice under two ids: one per name
  const wan = uni
    .filter((e) => e.domain === 'sensor' && /(^|\s)(wan|wlan)\b|\bclients$/i.test(e.name))
    .sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
  const extra = [...new Map(wan.map((e) => [lc(e.name), e.id])).values()];
  const devicesOut = [...gear.values()].sort((a, b) => a.name.localeCompare(b.name));
  return devicesOut.length || extra.length ? { devices: devicesOut, extra } : null;
}

/** A SMLIGHT Zigbee coordinator (connection, chip temperatures, firmware) and the Zigbee2MQTT bridge. */
function zigbee(entries, devices) {
  const sm = entries.filter((e) => e.platform === 'smlight' && SAFE.has(e.domain));
  const names = new Map();
  for (const e of sm) {
    const n = devices.get(e.deviceId)?.name ?? 'Coordinator';
    names.set(n, [...(names.get(n) ?? []), e]);
  }
  const coordinators = [...names].map(([name, pool]) => ({
    name,
    connections: pool
      .filter((e) => e.domain === 'binary_sensor' && e.device_class === 'connectivity')
      .map((e) => ({ id: e.id, name: after(e.name, name) })),
    temperatures: pool
      .filter((e) => e.domain === 'sensor' && e.device_class === 'temperature')
      .map((e) => ({ id: e.id, name: label(after(e.name, name)) })),
    uptimes: pool.filter((e) => e.domain === 'sensor' && /uptime$/i.test(e.name)).map((e) => e.id),
    updates: pool.filter((e) => e.domain === 'update').map((e) => e.id),
    owned: pool.map((e) => e.id),
  }));
  const bridgeOf = (e) => /^(zigbee2mqtt|z2m)_bridge_/.test(e.object) && e.platform === 'mqtt';
  const bridge = entries.filter((e) => bridgeOf(e) && SAFE.has(e.domain));
  const bridgeUpdate = entries.find(
    (e) => e.domain === 'update' && /^(zigbee2mqtt|z2m)(_|$)/.test(e.object),
  );
  const connection =
    bridge.find((e) => e.domain === 'binary_sensor' && e.device_class === 'connectivity')?.id ??
    null;
  const version = bridge.find((e) => e.domain === 'sensor' && /version$/i.test(e.name))?.id ?? null;
  const found = Boolean(coordinators.length || connection);
  return found
    ? {
        coordinators,
        bridge: { connection, version, update: bridgeUpdate?.id ?? null },
        owned: [...bridge.map((e) => e.id), ...(bridgeUpdate ? [bridgeUpdate.id] : [])],
      }
    : null;
}

const UPS_WORD = /(^|_)ups(_|$)/;

/** The rack: its light, a temperature sensor of it, and an UPS only when entities with `ups` in the id exist (the TrueNAS UPS service is a service, not an UPS). */
function rack(entries, cfg) {
  const lights = entries
    .filter(
      (e) => e.domain === 'light' && (/rack/i.test(e.object) || cfg.rack?.lights?.includes(e.id)),
    )
    .map((e) => e.id);
  const temperature =
    entries.find(
      (e) =>
        e.domain === 'sensor' &&
        e.device_class === 'temperature' &&
        /rack|cabinet|server_room/i.test(e.object),
    )?.id ?? null;
  const upsPool = entries.filter(
    (e) =>
      (e.domain === 'sensor' || e.domain === 'binary_sensor') &&
      e.platform !== 'truenas_link' &&
      (UPS_WORD.test(e.object) || cfg.ups?.includes(e.id)),
  );
  const rank = (e) => (e.device_class === 'battery' ? 0 : /state|status/i.test(e.name) ? 1 : 2);
  const ups = upsPool
    .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))
    .map((e) => e.id);
  return lights.length || temperature || ups.length ? { lights, temperature, ups, upsPool } : null;
}

/** HA's own backups (the `backup` integration): state, last successful, next scheduled. */
function haBackup(entries) {
  const pool = entries.filter((e) => e.platform === 'backup' && e.domain === 'sensor');
  const find = (re) => pool.find((e) => re.test(e.object))?.id ?? null;
  const out = {
    state: find(/manager_state$/),
    last: find(/last_successful_automatic_backup$/),
    next: find(/next_scheduled_automatic_backup$/),
  };
  return out.state || out.last || out.next ? out : null;
}

/** The names the lists of Maintenance show for the updates of the homelab ("Thor software update", "Sonarr app update"). */
function updateNames(lab) {
  const names = {};
  const name = (id, text) => id && (names[id] = text);
  for (const n of lab.hosts) name(n.update, `${n.label} software update`);
  if (lab.truenas) {
    name(lab.truenas.system.update, `${lab.truenas.name} system update`);
    for (const a of lab.truenas.apps) name(a.update, `${a.name} app update`);
  }
  return names;
}

/**
 * Finds the homelab. `entries` are the usable entities with `platform` and `deviceId`; `devices` the registry's `[{ id, name, model, viaDeviceId, disabled }]`; `cfg` the `homelab` map of
 * the config: `area` (the Home Assistant area the view takes, default `homelab`), `hosts` `{ thor: { name, where } }`, `names` `{ "ha.thor.housey.ro": "Home Assistant" }` (guest names),
 * `guestHost` `{ guest: node }`, `truenas` `{ name }`, `rack` `{ lights }`, `ups` ids, `hide` ids. Null when nothing of a homelab is there.
 */
export function detectHomelab(entries, devices, cfg = {}) {
  const hide = new Set(cfg.hide ?? []);
  const pool = entries.filter((e) => !hide.has(e.id));
  const dev = new Map(devices.map((d) => [d.id, d]));
  const px = proxmox(pool, dev, cfg);
  const nas = truenas(pool, dev, cfg);
  const net = network(pool, dev);
  const zb = zigbee(pool, dev);
  const rk = rack(pool, cfg);
  const backup = haBackup(pool);
  const hostName = (n) => cfg.hosts?.[n.key]?.name ?? cap(n.name);
  const hosts = px.nodes.map((n) => ({
    ...n,
    label: hostName(n),
    where: cfg.hosts?.[n.key]?.where ?? null,
  }));
  const guestName = (g) => cfg.names?.[g.name] ?? cap(g.name);
  const guests = px.guests.map((g) => ({ ...g, label: guestName(g) }));
  if (!hosts.length && !guests.length && !nas && !net && !zb && !rk) return null;
  const lab = {
    areaId: cfg.area ?? 'homelab',
    hosts,
    guests,
    storages: px.storages,
    truenas: nas,
    network: net,
    zigbee: zb,
    rack: rk ? { lights: rk.lights, temperature: rk.temperature, ups: rk.ups } : null,
    backup,
    twins: px.twins,
  };
  const owned = new Set([
    ...px.owned,
    ...(nas?.owned ?? []),
    ...(net?.devices.flatMap((d) => d.owned) ?? []),
    ...(net?.extra ?? []),
    ...(zb ? [...zb.coordinators.flatMap((c) => c.owned), ...zb.owned] : []),
    ...(rk ? [...rk.lights, ...rk.upsPool.map((e) => e.id)] : []),
    ...(backup ? Object.values(backup).filter(Boolean) : []),
  ]);
  lab.owned = owned;
  // the friendly name and device class of any entity the view picked (the model keeps only the usable ones, the homelab's readings are mostly diagnostics)
  const meta = new Map(entries.map((e) => [e.id, e]));
  lab.friendly = (id) => meta.get(id)?.name ?? id;
  lab.classOf = (id) => meta.get(id)?.device_class ?? '';
  lab.names = updateNames(lab);
  return lab;
}

/** Every service that counts toward "N of M running": the guests and the TrueNAS apps, as status ids. */
export const runningIds = (lab) => [
  ...lab.guests.filter((g) => g.status).map((g) => g.status),
  ...(lab.truenas?.apps.map((a) => a.id) ?? []),
];
