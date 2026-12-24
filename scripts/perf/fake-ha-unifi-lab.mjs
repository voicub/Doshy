// SYNTHETIC UniFi home lab for the fake Home Assistant (`node scripts/perf/fake-ha.mjs --unifi-lab`): the registry rows and entity ids the integrations create for a UniFi 24 port PoE
// switch, a Dream Machine Pro seen by UniFi Network AND UniFi Protect, a SLZB coordinator with a second tracker device, a Proxmox host entered twice (`_2` copies) with two virtual machines,
// the Dell tracker of that host, a UPS that only exists as two phone app sensors, a Zigbee rack LED light, and what is NOT rack equipment (a camera, an access point, a bridge, a smart plug).
// Names only; every state is a constant. For trying the Rack Manager import wizard (docs/rack-manager.md, "Example: a UniFi homelab rack") without a real Home Assistant.
import { u01 } from './fake-ha-fixtures.mjs';

const MIN = 60_000;
const iso = (t) => new Date(t).toISOString();
/** [entity id, entity name (null: the device's own name), category, disabled] */
const e = (id, name = null, category = null, off = false) => ({ id, name, category, off });
const diag = (id, name) => e(id, name, 'diagnostic');
const cfg = (id, name) => e(id, name, 'config');
const copy = (rows, n) => rows.map((r) => ({ ...r, id: `${r.id}${n}` }));

const NODE = [
  diag('binary_sensor.thor_status', 'Status'),
  diag('binary_sensor.thor_backup_status', 'Backup status'),
  cfg('button.thor_restart', 'Restart'),
  cfg('button.thor_start_all', 'Start all'),
  diag('sensor.thor_cpu_usage', 'CPU usage'),
  diag('sensor.thor_max_cpu', 'Max CPU'),
  diag('sensor.thor_disk_usage', 'Disk usage'),
  diag('sensor.thor_memory_usage', 'Memory usage'),
  diag('sensor.thor_memory_usage_percentage', 'Memory usage percentage'),
  diag('sensor.thor_uptime', 'Uptime'),
  e('sensor.thor_status', 'Status'),
];
const vm = (stem) => [
  diag(`binary_sensor.${stem}_status`, 'Status'),
  cfg(`button.${stem}_create_snapshot`, 'Create snapshot'),
  diag(`sensor.${stem}_cpu_usage`, 'CPU usage'),
  diag(`sensor.${stem}_uptime`, 'Uptime'),
  diag(`sensor.${stem}_network_input`, 'Network input'),
  e(`sensor.${stem}_status`, 'Status'),
];
const UNIFI = { maker: 'Ubiquiti Networks', platform: 'unifi' };

/** { id, name, maker, model, area, platform, rows } */
export const DEVICES = [
  {
    id: 'udm_protect',
    name: 'Dream Machine Professional',
    maker: 'Ubiquiti',
    model: 'UDM Pro',
    area: 'homelab',
    platform: 'unifiprotect',
    rows: [
      diag('sensor.dream_machine_professional_uptime', 'Uptime'),
      diag('sensor.dream_machine_professional_storage_utilization', 'Storage utilization'),
      e('sensor.dream_machine_professional_cpu_utilization', 'CPU utilization', 'diagnostic', true),
    ],
  },
  {
    id: 'udm_network',
    name: 'Dream Machine Professional',
    ...UNIFI,
    model: 'UDMPRO',
    area: 'homelab',
    rows: [
      diag('device_tracker.dream_machine_professional', null),
      diag('sensor.dream_machine_professional_uptime_2', 'Uptime'),
      diag('sensor.dream_machine_professional_state', 'State'),
      diag('sensor.dream_machine_professional_cpu_utilization_2', 'CPU utilization'),
      diag('sensor.dream_machine_professional_memory_utilization_2', 'Memory utilization'),
      cfg('button.dream_machine_professional_restart', 'Restart'),
    ],
  },
  {
    id: 'usw',
    name: 'USW-24-PoE',
    ...UNIFI,
    model: 'USL24PB',
    rows: [
      diag('device_tracker.usw_24_poe', null),
      diag('sensor.usw_24_poe_uptime', 'Uptime'),
      diag('sensor.usw_24_poe_state', 'State'),
      diag('sensor.usw_24_poe_cpu_utilization', 'CPU utilization'),
      diag('sensor.usw_24_poe_memory_utilization', 'Memory utilization'),
      cfg('button.usw_24_poe_restart', 'Restart'),
    ],
  },
  {
    id: 'slzb',
    name: 'SLZB-06P10',
    maker: 'SMLIGHT',
    model: 'SLZB-06p10',
    area: 'office',
    platform: 'smlight',
    rows: [
      diag('binary_sensor.slzb_06p10_ethernet', 'Ethernet'),
      diag('binary_sensor.slzb_06p10_vpn', 'VPN'),
      diag('sensor.slzb_06p10_core_chip_temp', 'Core chip temp'),
      diag('sensor.slzb_06p10_ram_usage', 'RAM usage'),
      diag('sensor.slzb_06p10_core_uptime', 'Core uptime'),
      cfg('switch.slzb_06p10_disable_leds', 'Disable LEDs'),
    ],
  },
  {
    id: 'slzb_net',
    name: 'SLZB-06P10',
    platform: 'unifi',
    rows: [diag('device_tracker.slzb_06p10', null)],
  },
  { id: 'thor', name: 'thor', model: 'Node', area: 'office', platform: 'proxmoxve', rows: NODE },
  {
    id: 'thor_2',
    name: 'thor',
    model: 'Node',
    area: 'office',
    platform: 'proxmoxve',
    rows: copy(NODE, '_2'),
  },
  {
    id: 'thor_dell',
    name: 'Thor',
    maker: 'Dell Inc.',
    platform: 'unifi',
    rows: [diag('device_tracker.ubuntu_server', null)],
  },
  {
    id: 'vm_nasty',
    name: 'Nasty',
    model: 'VM',
    area: 'office',
    platform: 'proxmoxve',
    rows: vm('nasty'),
  },
  {
    id: 'vm_nasty_2',
    name: 'Nasty',
    model: 'VM',
    area: 'office',
    platform: 'proxmoxve',
    rows: copy(vm('nasty'), '_2'),
  },
  {
    id: 'vm_ha',
    name: 'ha.thor.housey.ro',
    model: 'VM',
    platform: 'proxmoxve',
    rows: vm('ha_thor_housey_ro'),
  },
  {
    id: 'laptop',
    name: 'AIRNOVAX',
    maker: 'Apple',
    model: 'Mac15,13',
    platform: 'mobile_app',
    rows: [
      e('sensor.airnovax_internal_battery_level', 'Internal battery level'),
      e(
        'sensor.airnovax_smart_ups_1500_fw_653_18_i_usb_fw_7_3_level',
        'Smart-UPS 1500 FW:653.18.I USB FW:7.3 Level',
      ),
      e(
        'sensor.airnovax_smart_ups_1500_fw_653_18_i_usb_fw_7_3_state',
        'Smart-UPS 1500 FW:653.18.I USB FW:7.3 State',
      ),
    ],
  },
  {
    id: 'rack_light',
    name: 'Rack light',
    maker: 'Gledopto',
    model: 'Zigbee LED Controller RGBW (pro)',
    platform: 'mqtt',
    rows: [e('light.rack_light'), cfg('update.rack_light', 'Firmware')],
  },
  {
    id: 'camera',
    name: 'Front',
    maker: 'Ubiquiti',
    model: 'G5 Bullet',
    platform: 'unifiprotect',
    rows: [
      e('binary_sensor.front_motion', 'Motion'),
      diag('sensor.front_storage_used', 'Storage used'),
    ],
  },
  {
    id: 'ap',
    name: '1st floor U6+',
    ...UNIFI,
    model: 'UAPL6',
    rows: [diag('device_tracker.1st_floor_u6', null), diag('sensor.1st_floor_u6_uptime', 'Uptime')],
  },
  {
    id: 'z2m',
    name: 'Zigbee2MQTT Bridge',
    maker: 'Zigbee2MQTT',
    model: 'Bridge',
    platform: 'mqtt',
    rows: [e('binary_sensor.zigbee2mqtt_bridge_connection_state', 'Connection state')],
  },
  {
    id: 'plug',
    name: 'Homelab plug',
    model: 'Generic',
    area: 'homelab',
    platform: 'tasmota',
    rows: [e('switch.homelab_plug', null), e('sensor.homelab_plug_power', 'Power')],
  },
];

const stateOf = (id) => {
  if (id.startsWith('light.')) return 'on';
  if (id.startsWith('device_tracker.')) return 'home';
  if (id.startsWith('sensor.'))
    return /(uptime)$/.test(id)
      ? iso(Date.now() - 9 * 86_400_000)
      : /(state|status)(_\d)?$/.test(id)
        ? 'online'
        : '37';
  if (id.startsWith('binary_sensor.') || id.startsWith('switch.')) return 'on';
  return 'unknown';
};
const attrsOf = (id, name) => ({
  friendly_name: name,
  ...(id.startsWith('sensor.') &&
  /(utilization|percentage|cpu_usage|disk_usage|ram_usage|memory_usage|level)/.test(id)
    ? { unit_of_measurement: '%' }
    : {}),
  ...(id.startsWith('sensor.') && /uptime/.test(id) ? { device_class: 'timestamp' } : {}),
  ...(id.startsWith('light.')
    ? { rgb_color: [255, 180, 120], brightness: 200, supported_color_modes: ['rgb'] }
    : {}),
});
export const area = (id, name, home) => {
  if (!home.areas.some((a) => a.area_id === id))
    home.areas.push({
      area_id: id,
      name,
      floor_id: home.floors[0]?.floor_id ?? null,
      picture: null,
      aliases: [],
      icon: null,
      labels: [],
    });
};

/** Adds devices (`{ id, name, maker, model, area, platform, via, rows }`) to a fake home: states, device and entity registry rows. `via` is the id of the parent device. `state` overrides the invented state of an entity id. */
export function addDevices(home, devices, state = {}) {
  const now = Date.now();
  let n = 96000 + home.specs.length;
  for (const d of devices) {
    const id = `dev_unifilab_${d.id}`;
    home.devices.push({
      id,
      name: d.name,
      area_id: d.area ?? null,
      ...(d.maker ? { manufacturer: d.maker } : {}),
      ...(d.model ? { model: d.model } : {}),
      via_device_id: d.via ? `dev_unifilab_${d.via}` : null,
      disabled_by: null,
    });
    for (const r of d.rows) {
      const friendly = r.name && r.name !== d.name ? `${d.name} ${r.name}` : d.name;
      const domain = r.id.split('.')[0];
      if (!r.off) {
        home.specs.push({
          id: r.id,
          domain,
          name: friendly,
          n: n++,
          options: null,
          device: id,
          area: d.area ?? null,
          kind: null,
        });
        home.states.set(r.id, {
          entity_id: r.id,
          state: state[r.id] ?? stateOf(r.id),
          attributes: attrsOf(r.id, friendly),
          last_changed: iso(now - 20 * MIN),
          last_updated: iso(now - MIN),
          context: { id: `01UNI${n}` },
        });
        if (d.area) home.areaEntities?.get?.(d.area)?.push(r.id);
      }
      home.registry.push({
        entity_id: r.id,
        id: u01(r.id).toString(16).slice(2, 34),
        device_id: id,
        area_id: null,
        platform: d.platform,
        name: r.name,
        original_name: r.name,
        device_class: null,
        original_device_class: null,
        disabled_by: r.off ? 'user' : null,
        hidden_by: null,
        entity_category: r.category,
        unique_id: `unifilab-${r.id}`,
        labels: [],
        options: {},
      });
    }
  }
}

/** Adds the UniFi lab to a fake home: states, devices, registry rows and the areas Homelab and Office. */
export function addUnifiLab(home) {
  area('homelab', 'Homelab', home);
  area('office', 'Office', home);
  addDevices(home, DEVICES);
}
