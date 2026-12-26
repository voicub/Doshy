// The Homelab view: a monitoring page for the servers, what runs on them, the storage, the backups, the network, the Zigbee coordinator and the rack. Everything comes from
// `home.lab` (homelab-data.mjs: found by platform and device, never by a list of ids); a section exists only when its data does. Status and readings are shown with the
// `doshy-services` card; nothing here ever offers a button of Proxmox or TrueNAS (the detector never picks one).
import { SCREEN, rows } from './cards.mjs';
import { viewOf } from './view-shell.mjs';

const MAX_DATASETS = 10;
const SERVICE_READINGS = ['cpu', 'memory', 'uptime'];
const RACK_HEIGHT = '16/9'; // a wide card: the rack (tall and narrow) stands beside its front view

/** Drops the keys that are null or false: an item has only the readings it found. */
const clean = (o) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== false),
  );
const items = (list) => list.map(clean);

const hostItem = (n) =>
  clean({
    entity: n.status,
    name: n.label,
    kind: 'service',
    icon: 'mdi:server',
    cpu: n.cpu,
    memory: n.memory,
    uptime: n.uptime,
    update: n.update,
  });
const guestItem = (g) =>
  clean({
    entity: g.status,
    name: g.label,
    kind: g.kind === 'vm' ? 'vm' : 'container',
    cpu: g.cpu,
    memory: g.memory,
    uptime: g.uptime,
  });
const appItem = (a) => clean({ entity: a.id, name: a.name, kind: 'app', update: a.update });
const NETWORK_ICONS = [
  [/dream|udm|gateway|router/i, 'mdi:router-network'],
  [/usw|switch/i, 'mdi:switch'],
  [/u6|u7|ap\b|access|wifi/i, 'mdi:access-point'],
];
const networkItem = (d) =>
  clean({
    entity: d.state ?? d.update,
    name: d.name,
    kind: 'service',
    icon: NETWORK_ICONS.find(([re]) => re.test(d.name))?.[1] ?? 'mdi:lan',
    cpu: d.cpu,
    memory: d.memory,
    uptime: d.uptime,
    update: d.update,
  });

/** The guests of one host as a group: the host's name (and where it stands), its guests. Guests whose host is not known go to "Cluster". */
export function serviceGroups(lab) {
  const known = new Set(lab.hosts.map((n) => n.key));
  const groups = lab.hosts
    .map((n) => ({
      name: n.where ? `${n.label} (${n.where})` : n.label,
      icon: 'mdi:server',
      items: items(lab.guests.filter((g) => g.status && g.host === n.key).map(guestItem)),
    }))
    .filter((g) => g.items.length);
  const loose = lab.guests.filter((g) => g.status && !known.has(g.host));
  if (loose.length)
    groups.push({
      name: 'Cluster',
      icon: 'mdi:server-network',
      items: items(loose.map(guestItem)),
    });
  return groups;
}

const statusStrip = (lab, { doshy }) => {
  const nas = lab.truenas;
  const groups = [
    {
      name: 'Services',
      icon: 'mdi:application-cog-outline',
      items: [
        ...lab.guests.filter((g) => g.status).map(guestItem),
        ...(nas?.apps.map(appItem) ?? []),
      ],
    },
    {
      name: 'Hosts',
      icon: 'mdi:server',
      items: items(lab.hosts.filter((n) => n.status).map(hostItem)),
    },
    {
      name: 'Storage',
      icon: 'mdi:harddisk',
      items: [
        ...(nas?.pools.map((p) => ({ entity: p.healthy, name: p.name, kind: 'storage' })) ?? []),
        ...lab.storages
          .filter((s) => s.status)
          .map((s) => ({ entity: s.status, name: s.name, kind: 'storage' })),
      ],
    },
    {
      name: 'Backups',
      icon: 'mdi:backup-restore',
      items: lab.hosts
        .filter((n) => n.backupStatus)
        .map((n) => ({ entity: n.backupStatus, name: `${n.label} backup`, kind: 'service' })),
    },
    {
      name: 'Network',
      icon: 'mdi:lan',
      items: items((lab.network?.devices ?? []).filter((d) => d.state).map(networkItem)),
    },
    {
      name: 'Zigbee',
      icon: 'mdi:zigbee',
      items: [
        ...(lab.zigbee?.bridge.connection
          ? [{ entity: lab.zigbee.bridge.connection, name: 'Zigbee2MQTT', kind: 'service' }]
          : []),
      ],
    },
    ...(lab.rack?.ups.length
      ? [
          {
            name: 'UPS',
            icon: 'mdi:battery-charging-outline',
            items: [{ entity: lab.rack.ups[0], name: 'UPS', kind: 'service' }],
          },
        ]
      : []),
  ].filter((g) => g.items.length);
  if (!groups.length) return null;
  return doshy(
    'services',
    { name: 'Everything at a glance', layout: 'compact', groups },
    { cols: 12 },
  );
};

/** The Homelab view's first section: its name, the way home and the status strip. */
function header(lab, c) {
  const { doshy, go, heading } = c;
  const back = doshy(
    'quick',
    {
      items: [{ name: 'Home', icon: 'mdi:home-variant-outline', tap_action: go('home') }],
      layout: 'pills',
    },
    { cols: 12 },
  );
  return {
    type: 'grid',
    column_span: 2,
    cards: [heading('Homelab', 'mdi:server-network', {}, []), back, statusStrip(lab, c)]
      .filter(Boolean)
      .map((card) =>
        card.type === 'heading' || (card.grid_options?.columns ?? 12) === 12
          ? { ...card, grid_options: { ...card.grid_options, columns: 'full' } }
          : card,
      ),
  };
}

/**
 * The rack in 3D: the iframe card on `rack:<name>` (`homelab.rackView` in the config: the rack's name in Doshy's Rack panel), or on `rack` (the first rack of the plan) when the registry shows
 * rack readings (a rack light, a UPS) and no name is given. It stands beside its front view on a wide card. Only with `cards3d`; the Homelab view's one 3D card (the scene is the
 * heaviest thing a dashboard can hold).
 */
function rack3d(home, { section, view3d, opts }) {
  const name = String(opts.rackName ?? '').trim();
  if (!opts.cards3d || !(name || home.lab.rack)) return null;
  const view = name ? `rack:${name}` : 'rack';
  return section(
    'Rack in 3D',
    'mdi:server-network',
    [view3d(view, { height: RACK_HEIGHT, panel: true })],
    {
      span: 2,
    },
  );
}

const ringsOf = (n) =>
  [
    n.cpu && { entity: n.cpu, name: 'CPU', unit: '%', min: 0, max: 100 },
    n.memory && { entity: n.memory, name: 'Memory', unit: '%', min: 0, max: 100 },
  ].filter(Boolean);

/** A rings gauge: half a row next to its neighbour on a tablet or desktop, a whole row on a phone, where half a card is too narrow for the numbers inside the rings. */
const ringGauge = (doshy, config) =>
  [
    [12, SCREEN.phone],
    [6, SCREEN.notPhone],
  ].map(([cols, show]) =>
    doshy('gauge', { style: 'rings', show_label: true, ...config }, { cols, rows: 3, show }),
  );

function hosts(lab, { doshy, section }) {
  const list = lab.hosts.filter((n) => n.status);
  if (!list.length) return null;
  const gauges = list
    .filter((n) => ringsOf(n).length)
    .flatMap((n) => ringGauge(doshy, { rings: ringsOf(n), label: n.label }));
  return section('Hosts', 'mdi:server', [
    doshy(
      'services',
      {
        name: 'Proxmox hosts',
        layout: 'list',
        show: SERVICE_READINGS,
        groups: [{ name: 'Hosts', icon: 'mdi:server', items: items(list.map(hostItem)) }],
      },
      { cols: 12 },
    ),
    ...gauges,
  ]);
}

/** The same groups as a list on a phone and as a table (columns for CPU, memory and uptime) on a tablet or desktop. */
const adaptive = ({ doshy }, name, groups, extra = {}) => [
  doshy(
    'services',
    { name, layout: 'list', show: SERVICE_READINGS, groups, ...extra },
    { cols: 12, show: SCREEN.phone },
  ),
  doshy(
    'services',
    { name, layout: 'table', show: SERVICE_READINGS, groups, ...extra },
    { cols: 12, show: SCREEN.notPhone },
  ),
];

function services(lab, c) {
  const groups = serviceGroups(lab);
  if (!groups.length) return null;
  return c.section(
    'Services by host',
    'mdi:application-cog-outline',
    adaptive(c, 'Services', groups, { down_first: true }),
    { span: 2 },
  );
}

const entityRows = (ids, names = {}) =>
  ids
    .filter(Boolean)
    .map((entity) => ({ entity, ...(names[entity] ? { name: names[entity] } : {}) }));

function truenasApps(lab, { doshy, section }) {
  const nas = lab.truenas;
  if (!nas || !nas.apps.length) return null;
  return section(
    `${nas.name} apps`,
    'mdi:apps',
    [
      doshy(
        'services',
        {
          name: `${nas.name} apps`,
          layout: 'grid',
          columns: 0,
          down_first: true,
          groups: [{ name: 'Apps', icon: 'mdi:apps', items: items(nas.apps.map(appItem)) }],
        },
        { cols: 12 },
      ),
      nas.services.length &&
        doshy(
          'services',
          {
            name: `${nas.name} services`,
            layout: 'grid',
            columns: 0,
            groups: [
              {
                name: 'Services',
                icon: 'mdi:cog-transfer-outline',
                items: nas.services.map((s) => ({ entity: s.id, name: s.name, kind: 'service' })),
              },
            ],
          },
          { cols: 12 },
        ),
    ],
    { span: 2 },
  );
}

function truenasStorage(lab, { doshy, ha, section }) {
  const nas = lab.truenas;
  if (!nas) return null;
  const { system } = nas;
  const rings = [
    system.cpu && { entity: system.cpu, name: 'CPU', unit: '%', min: 0, max: 100 },
    system.memory && { entity: system.memory, name: 'Memory', unit: '%', min: 0, max: 100 },
  ].filter(Boolean);
  const poolBars = nas.pools
    .filter((p) => p.free)
    .map((p) => ({ entity: p.free, name: `${p.name} free` }));
  const glance = [
    system.criticalAlerts,
    system.alerts,
    system.rebootRequired,
    system.temperature,
  ].filter(Boolean);
  // the system itself as a row: its firmware entity is the status (up to date or an update waits), with CPU, memory and uptime under it
  const statusId = system.update ?? nas.pools[0]?.healthy;
  const systemItem =
    statusId &&
    clean({
      entity: statusId,
      name: nas.name,
      kind: 'service',
      icon: 'mdi:nas',
      cpu: system.cpu,
      memory: system.memory,
      uptime: system.uptime,
    });
  const cards = [
    ...(rings.length ? ringGauge(doshy, { rings, label: nas.name }) : []),
    systemItem &&
      doshy(
        'services',
        {
          name: nas.name,
          layout: 'list',
          show: SERVICE_READINGS,
          groups: [{ name: 'System', icon: 'mdi:nas', items: [systemItem] }],
        },
        { cols: 6 },
      ),
    glance.length &&
      ha(
        'glance',
        {
          entities: entityRows(glance, {
            [system.alerts]: 'Alerts',
            [system.criticalAlerts]: 'Critical alerts',
            [system.rebootRequired]: 'Reboot required',
            [system.temperature]: 'Temperature',
          }),
          show_state: true,
          columns: 4,
        },
        { cols: 12 },
      ),
    nas.pools.length &&
      doshy(
        'services',
        {
          name: 'Pools',
          layout: 'list',
          groups: [
            {
              name: 'Pools',
              icon: 'mdi:harddisk',
              items: nas.pools.map((p) => ({ entity: p.healthy, name: p.name, kind: 'storage' })),
            },
          ],
        },
        { cols: 12 },
      ),
    poolBars.length &&
      doshy(
        'bar',
        { name: 'Free space by pool', mode: 'bars', entities: poolBars, unit: 'GB' },
        { cols: 12 },
      ),
    nas.datasets.length &&
      doshy(
        'bar',
        {
          name: 'Biggest datasets',
          mode: 'ranking',
          sort: 'desc',
          top: MAX_DATASETS,
          unit: 'GB',
          entities: nas.datasets.map((d) => ({ entity: d.id, name: d.name })),
        },
        { cols: 12 },
      ),
    nas.disks.length &&
      doshy(
        'bar',
        {
          name: 'Disk temperatures',
          mode: 'ranking',
          sort: 'desc',
          unit: '°C',
          max: 70,
          entities: nas.disks.map((d) => ({ entity: d.id, name: d.name })),
        },
        { cols: 12 },
      ),
  ];
  return section(`${nas.name}: system and storage`, 'mdi:nas', cards, { span: 2 });
}

function backups(lab, { doshy, ha, section }) {
  const pbs = lab.guests.filter((g) => g.status && /pbs|backup/i.test(g.name));
  const store = lab.storages.filter((s) => s.usage && /pbs|backup/i.test(s.name));
  const nodes = lab.hosts.filter((n) => n.backupStatus);
  const own = lab.backup;
  if (!pbs.length && !store.length && !nodes.length && !own) return null;
  const last = [
    ...nodes
      .filter((n) => n.lastBackup)
      .map((n) => ({ entity: n.lastBackup, name: `${n.label}: last backup` })),
    ...(own?.last ? [{ entity: own.last, name: 'Home Assistant: last backup' }] : []),
    ...(own?.next ? [{ entity: own.next, name: 'Home Assistant: next backup' }] : []),
  ];
  const groups = [
    nodes.length && {
      name: 'Proxmox backups',
      icon: 'mdi:backup-restore',
      items: nodes.map((n) => ({
        entity: n.backupStatus,
        name: `${n.label} backup`,
        kind: 'service',
      })),
    },
    pbs.length && {
      name: 'Backup server',
      icon: 'mdi:server-security',
      items: items(pbs.map(guestItem)),
    },
  ].filter(Boolean);
  return section('Backups', 'mdi:backup-restore', [
    groups.length &&
      doshy(
        'services',
        { name: 'Backups', layout: 'list', show: SERVICE_READINGS, groups },
        { cols: 12 },
      ),
    ...store.map((s) =>
      doshy(
        'gauge',
        { entity: s.usage, name: `${s.name} used`, style: 'radial', min: 0, max: 100 },
        { cols: 6, rows: 3 },
      ),
    ),
    last.length && ha('entities', { entities: last }, { cols: 12 }),
  ]);
}

function network(home, c) {
  const net = home.lab.network;
  if (!net) return null;
  const { doshy, section } = c;
  const gear = net.devices.filter((d) => d.state || d.update);
  const groups = gear.length
    ? [{ name: 'Network', icon: 'mdi:lan', items: items(gear.map(networkItem)) }]
    : [];
  return section('Network', 'mdi:lan', [
    ...(groups.length ? adaptive(c, 'Network', groups) : []),
    net.extra.length &&
      doshy(
        'sensors',
        {
          entities: net.extra.map((entity) => ({
            entity,
            name: home.lab.friendly(entity),
            sparkline: true,
          })),
          layout: 'tiles',
          columns: 0,
        },
        { cols: 12 },
      ),
  ]);
}

function zigbee(lab, { doshy, ha, section }) {
  const zb = lab.zigbee;
  if (!zb) return null;
  const items = zb.coordinators
    .map((k) => {
      const main = k.connections.find((x) => /ethernet/i.test(x.name)) ?? k.connections[0];
      return (
        main &&
        clean({
          entity: main.id,
          name: k.name,
          kind: 'service',
          icon: 'mdi:zigbee',
          update: k.updates[0],
        })
      );
    })
    .filter(Boolean);
  if (zb.bridge.connection)
    items.push(
      clean({
        entity: zb.bridge.connection,
        name: 'Zigbee2MQTT bridge',
        kind: 'service',
        update: zb.bridge.update,
      }),
    );
  const links = zb.coordinators.flatMap((k) =>
    k.connections.map((x) => ({ entity: x.id, name: x.name || k.name })),
  );
  const temps = zb.coordinators
    .flatMap((k) => k.temperatures)
    .map((t) => ({ entity: t.id, name: t.name, sparkline: true, warn_above: 70, alert_above: 85 }));
  return section('Zigbee', 'mdi:zigbee', [
    items.length &&
      doshy(
        'services',
        {
          name: 'Zigbee',
          layout: 'list',
          groups: [{ name: 'Coordinator and bridge', icon: 'mdi:zigbee', items }],
        },
        { cols: 12 },
      ),
    links.length && ha('glance', { entities: links, show_state: true, columns: 4 }, { cols: 12 }),
    temps.length &&
      doshy('sensors', { entities: temps, layout: 'tiles', columns: 0 }, { cols: 12 }),
  ]);
}

const upsName = (lab, id) => {
  if (lab.classOf(id) === 'battery') return 'UPS battery';
  return /state|status/i.test(lab.friendly(id)) ? 'UPS state' : 'UPS';
};

function rackSection(home, { doshy, section }) {
  const rack = home.lab.rack;
  if (!rack) return null;
  const battery = rack.ups.find((id) => home.lab.classOf(id) === 'battery');
  // the battery is the gauge; the other readings of the UPS are tiles
  const ups = rack.ups
    .filter((id) => id !== battery)
    .map((entity) => ({ entity, name: upsName(home.lab, entity), sparkline: true }));
  return section('Rack', 'mdi:server-network', [
    rack.lights.length &&
      doshy(
        'lights',
        { entities: rows(rack.lights, home.names), layout: 'orbs', orb_size: 56 },
        { cols: 12 },
      ),
    rack.temperature &&
      doshy(
        'sensors',
        {
          entities: [
            {
              entity: rack.temperature,
              name: 'Rack temperature',
              sparkline: true,
              warn_above: 35,
              alert_above: 45,
            },
          ],
          layout: 'tiles',
          columns: 0,
        },
        { cols: 12 },
      ),
    battery &&
      doshy(
        'gauge',
        { entity: battery, name: 'UPS battery', style: 'radial', min: 0, max: 100 },
        { cols: 6, rows: 3 },
      ),
    ups.length && doshy('sensors', { entities: ups, layout: 'tiles', columns: 0 }, { cols: 12 }),
  ]);
}

function history(lab, { doshy, section }) {
  const nodes = lab.hosts.filter((n) => n.cpu || n.memory);
  const pools = lab.truenas?.pools.filter((p) => p.free) ?? [];
  const cpu = nodes.filter((n) => n.cpu).map((n) => ({ entity: n.cpu, name: n.label }));
  const mem = nodes.filter((n) => n.memory).map((n) => ({ entity: n.memory, name: n.label }));
  const free = pools.map((p) => ({ entity: p.free, name: `${p.name} free` }));
  const chart = (name, series) =>
    series.length &&
    doshy(
      'chart',
      { name, series, chart_type: 'spline', period: 'day', show_legend: true },
      { cols: 12, rows: 5, show: SCREEN.notPhone },
    );
  const phone = [...cpu, ...mem.map((s) => ({ ...s, name: `${s.name} memory` }))];
  const cards = [
    chart('Host CPU, last 24 hours', cpu),
    chart('Host memory, last 24 hours', mem),
    chart(`${lab.truenas?.name ?? 'Pool'} free space, last 24 hours`, free),
    phone.length &&
      doshy(
        'sensors',
        { entities: phone.map((s) => ({ ...s, sparkline: true })), layout: 'tiles', columns: 0 },
        { cols: 12, show: SCREEN.phone },
      ),
  ];
  return cards.some(Boolean)
    ? section('Last 24 hours', 'mdi:chart-line', cards, { span: 2 })
    : null;
}

/** The Homelab view, or null when the registry held no homelab. */
export function homelabView(home, c) {
  const lab = home.lab;
  if (!lab) return null;
  return viewOf('Homelab', 'homelab', 'mdi:server-network', [
    header(lab, c),
    rack3d(home, c),
    hosts(lab, c),
    services(lab, c),
    truenasApps(lab, c),
    truenasStorage(lab, c),
    backups(lab, c),
    network(home, c),
    zigbee(lab, c),
    rackSection(home, c),
    history(lab, c),
  ]);
}
