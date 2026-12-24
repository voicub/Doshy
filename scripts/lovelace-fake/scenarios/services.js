// Scenarios of doshy-services (SYNTHETIC homelab from services-family.js): every layout, a stopped and an unavailable service, updates, readings, many items and a restyled card.
// ?s=<name>&w=390&dark=1
const guest = (slug, extra = {}) => ({
  entity: `binary_sensor.svc_${slug}_status`,
  cpu: `sensor.svc_${slug}_cpu`,
  memory: `sensor.svc_${slug}_memory`,
  disk: `sensor.svc_${slug}_disk`,
  uptime: `sensor.svc_${slug}_uptime`,
  ...extra,
});
const withUpdate = (slug, extra = {}) => guest(slug, { update: `update.svc_${slug}`, ...extra });

const thor = {
  name: 'Thor',
  icon: 'mdi:desktop-tower',
  items: [
    guest('docker', { name: 'Docker', kind: 'container' }),
    guest('zoraxy', { name: 'Zoraxy', kind: 'container' }),
    withUpdate('ha', { name: 'Home Assistant', kind: 'vm' }),
    guest('win', { name: 'Windows 11', kind: 'vm' }),
  ],
};
const odin = {
  name: 'Odin',
  icon: 'mdi:server',
  items: [
    guest('nasty', { name: 'Nasty', kind: 'vm' }),
    withUpdate('pbs', { name: 'Backup server', kind: 'vm' }),
    guest('huginn', { name: 'Huginn', kind: 'container' }),
  ],
};
const APPS = [
  'plex',
  'sonarr',
  'radarr',
  'jellyfin',
  'nextcloud',
  'immich',
  'grafana',
  'paperless',
];
const nasty = {
  name: 'Nasty apps',
  icon: 'mdi:nas',
  items: APPS.map((a) => ({
    entity: `binary_sensor.svc_app_${a}`,
    update: `update.svc_app_${a}`,
    kind: 'app',
  })),
};
const nas = {
  name: 'Nasty services',
  icon: 'mdi:folder-network',
  items: ['smb', 'nfs', 'ssh', 'smart'].map((s) => ({
    entity: `binary_sensor.svc_nas_${s}`,
    kind: 'service',
  })),
};
const storage = {
  name: 'Storage',
  icon: 'mdi:harddisk',
  items: [
    {
      entity: 'binary_sensor.svc_storage_local',
      disk: 'sensor.svc_storage_local_disk',
      kind: 'storage',
    },
    {
      entity: 'binary_sensor.svc_storage_pbs',
      disk: 'sensor.svc_storage_pbs_disk',
      kind: 'storage',
    },
  ],
};
const many = {
  name: 'Many',
  items: Array.from({ length: 24 }, (_, i) => ({ entity: `binary_sensor.svc_many_${i + 1}` })),
};

const card = (config, cols = 12) => ({
  cols,
  config: { type: 'custom:doshy-services', ...config },
});

export const scenarios = {
  'services-list': {
    cards: [
      card({ name: 'Services', groups: [thor, odin, storage] }),
      card({ name: 'Down first, by name', down_first: true, sort: 'name', groups: [thor, nasty] }),
      card({ name: 'CPU only', show: ['cpu'], groups: [thor] }),
      card({ show_summary: false, groups: [nas] }),
    ],
  },
  'services-grid': {
    cards: [
      card({ name: 'Tiles', layout: 'grid', groups: [thor, odin] }),
      card({ name: 'Two columns', layout: 'grid', columns: 2, groups: [nasty] }),
      card({ layout: 'grid', groups: [nas, storage], performance: 'eco' }, 6),
    ],
  },
  'services-compact': {
    cards: [
      card({ name: 'Dots', layout: 'compact', groups: [thor, odin, nasty, nas] }),
      card({ layout: 'compact', groups: [many] }),
    ],
  },
  'services-table': {
    cards: [
      card({ name: 'Table', layout: 'table', groups: [thor, odin, storage] }),
      card({ layout: 'table', groups: [nasty] }),
      card({ layout: 'table', show: ['cpu', 'memory'], groups: [thor], down_first: true }),
    ],
  },
  'services-states': {
    cards: [
      card({
        name: 'Status words',
        groups: [
          {
            name: 'Every state',
            items: [
              { entity: 'binary_sensor.svc_docker_status', name: 'Running' },
              { entity: 'binary_sensor.svc_win_status', name: 'Stopped' },
              { entity: 'binary_sensor.svc_huginn_status', name: 'Unavailable' },
              { entity: 'binary_sensor.svc_nope_missing', name: 'No such entity' },
              { entity: 'sensor.svc_vm_state', name: 'Text status running' },
              { entity: 'sensor.svc_vm_paused', name: 'Text status paused' },
              { entity: 'update.svc_firmware', name: 'Update entity as status', kind: 'app' },
              { entity: 'binary_sensor.svc_raid_problem', name: 'Problem sensor' },
              withUpdate('ha', { name: 'Update available chip' }),
            ],
          },
        ],
      }),
      card({
        name: 'All running',
        groups: [
          {
            name: 'Quiet',
            items: [guest('docker', { name: 'Docker' }), guest('zoraxy', { name: 'Zoraxy' })],
          },
        ],
      }),
      card({ name: 'Empty' }),
    ],
  },
  'services-many': {
    cards: [
      card({ name: 'Sixteen rows', groups: [{ ...many, items: many.items.slice(0, 16) }] }),
      card({
        name: 'Twelve tiles',
        layout: 'grid',
        groups: [{ ...many, items: many.items.slice(0, 12) }],
      }),
      card({ name: 'Twenty four rows', layout: 'table', groups: [many] }),
    ],
  },
  'services-styled': {
    cards: [
      card({
        name: 'Cyber',
        groups: [thor, odin],
        look: { preset: 'cyber-neon' },
        elements: { name: { font_family: 'mono' }, group: { color: 'accent' } },
        rules: [
          {
            entity: 'binary_sensor.svc_win_status',
            value: 'off',
            element: 'row',
            style: { glow: 60 },
          },
        ],
      }),
      card({
        name: 'Aurora grid',
        layout: 'grid',
        groups: [thor],
        look: { preset: 'aurora' },
        theme: 'light',
      }),
      card({
        name: 'Tapped',
        groups: [
          {
            name: 'Actions',
            items: [
              {
                entity: 'binary_sensor.svc_docker_status',
                name: 'Tap navigates',
                tap_action: { action: 'navigate', navigation_path: '/lovelace/docker' },
              },
              {
                entity: 'binary_sensor.svc_zoraxy_status',
                name: 'More info, hold goes to the homelab view',
                hold_action: { action: 'navigate', navigation_path: '/lovelace/homelab' },
              },
            ],
          },
        ],
      }),
    ],
  },
};
