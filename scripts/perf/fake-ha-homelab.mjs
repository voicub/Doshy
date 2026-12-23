// SYNTHETIC homelab for the fake Home Assistant (`node scripts/perf/fake-ha.mjs --homelab`): a UniFi style gateway and 24 port PoE switch, a TrueNAS box, an Ubuntu server, a Zigbee
// coordinator, a Proxmox host, a Pi-hole, a NUT UPS, a PDU with outlet power, an ESPHome board, a rack door contact and a WLED strip light (`light.rack_led`), all in an area called Homelab. The entity ids have the SHAPES of a
// real homelab (names only); every value is a formula here, none is a reading. Used to try the Rack Manager (docs/rack-manager.md) without a real Home Assistant.
import { u01 } from './fake-ha-fixtures.mjs';

const MIN = 60_000;
const iso = (t) => new Date(t).toISOString();
const wave = (key, t, lo, hi, period = 15 * MIN) =>
  Math.round((lo + (hi - lo) * (0.5 + 0.5 * Math.sin(t / period + u01(key) * 6.28))) * 10) / 10;

/** [slug, name, manufacturer, model, [[entity id, domain, friendly name, state fn or value, attributes]]] */
const DEVICES = (now) => [
  [
    'udm',
    'Dream Machine Pro',
    'Ubiquiti',
    'UDM-Pro',
    [
      [
        'binary_sensor.dream_machine_professional_wan_connectivity',
        'binary_sensor',
        'Dream Machine Professional WAN',
        'on',
        { device_class: 'connectivity' },
      ],
      [
        'binary_sensor.dream_machine_professional_lan_1',
        'binary_sensor',
        'Dream Machine Professional LAN 1',
        'on',
        { device_class: 'connectivity' },
      ],
      [
        'binary_sensor.dream_machine_professional_lan_2',
        'binary_sensor',
        'Dream Machine Professional LAN 2',
        'off',
        { device_class: 'connectivity' },
      ],
      [
        'device_tracker.dream_machine_professional',
        'device_tracker',
        'Dream Machine Professional',
        'home',
        { source_type: 'router' },
      ],
      [
        'sensor.dream_machine_professional_cpu_utilization',
        'sensor',
        'Dream Machine Professional CPU utilization',
        () => wave('udmcpu', now, 5, 35),
        { unit_of_measurement: '%', state_class: 'measurement' },
      ],
      [
        'sensor.dream_machine_professional_memory_utilization',
        'sensor',
        'Dream Machine Professional memory utilization',
        () => wave('udmmem', now, 40, 55),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.dream_machine_professional_temperature',
        'sensor',
        'Dream Machine Professional temperature',
        () => wave('udmtemp', now, 52, 64),
        { unit_of_measurement: '°C', device_class: 'temperature' },
      ],
      [
        'sensor.dream_machine_professional_uptime',
        'sensor',
        'Dream Machine Professional uptime',
        () => new Date(now - 9 * 86_400_000).toISOString(),
        { device_class: 'timestamp' },
      ],
    ],
  ],
  [
    'usw',
    'USW 24 PoE',
    'Ubiquiti',
    'USW-24-POE',
    [
      [
        'device_tracker.usw_24_poe',
        'device_tracker',
        'USW 24 PoE',
        'home',
        { source_type: 'router' },
      ],
      [
        'sensor.usw_24_poe_power',
        'sensor',
        'USW 24 PoE power',
        () => wave('uswp', now, 38, 74),
        { unit_of_measurement: 'W', device_class: 'power' },
      ],
      [
        'sensor.usw_24_poe_temperature',
        'sensor',
        'USW 24 PoE temperature',
        () => wave('uswt', now, 44, 51),
        { unit_of_measurement: '°C', device_class: 'temperature' },
      ],
      [
        'sensor.usw_24_poe_poe_power',
        'sensor',
        'USW 24 PoE PoE power',
        () => wave('uswpoe', now, 20, 48),
        { unit_of_measurement: 'W', device_class: 'power' },
      ],
      ...Array.from({ length: 6 }, (_, i) => [
        `switch.usw_24_poe_port_${i + 1}_poe`,
        'switch',
        `USW 24 PoE Port ${i + 1} PoE`,
        i % 5 === 4 ? 'off' : 'on',
        {},
      ]),
    ],
  ],
  [
    'truenas',
    'TrueNAS',
    'iXsystems',
    'TrueNAS SCALE',
    [
      [
        'device_tracker.truenas_installer',
        'device_tracker',
        'truenas installer',
        'home',
        { source_type: 'router' },
      ],
      [
        'sensor.truenas_cpu_usage',
        'sensor',
        'TrueNAS CPU usage',
        () => wave('tncpu', now, 3, 40),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.truenas_memory_used',
        'sensor',
        'TrueNAS memory used',
        () => wave('tnmem', now, 55, 70),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.truenas_tank_free_space',
        'sensor',
        'TrueNAS tank free space',
        41.2,
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.truenas_power',
        'sensor',
        'TrueNAS power',
        () => wave('tnpow', now, 78, 96),
        { unit_of_measurement: 'W', device_class: 'power' },
      ],
      [
        'sensor.truenas_temperature',
        'sensor',
        'TrueNAS temperature',
        () => wave('tntemp', now, 38, 47),
        { unit_of_measurement: '°C', device_class: 'temperature' },
      ],
    ],
  ],
  [
    'ubuntu',
    'Ubuntu server',
    'Dell',
    'PowerEdge R340',
    [
      [
        'device_tracker.ubuntu_server',
        'device_tracker',
        'ubuntu server',
        'home',
        { source_type: 'router' },
      ],
      [
        'sensor.ubuntu_server_cpu_load',
        'sensor',
        'Ubuntu server CPU load',
        () => wave('ubcpu', now, 8, 70, 7 * MIN),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.ubuntu_server_memory_use',
        'sensor',
        'Ubuntu server memory use',
        () => wave('ubmem', now, 30, 62),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.ubuntu_server_disk_use',
        'sensor',
        'Ubuntu server disk use',
        63,
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.ubuntu_server_power',
        'sensor',
        'Ubuntu server power',
        () => wave('ubpow', now, 92, 140, 7 * MIN),
        { unit_of_measurement: 'W', device_class: 'power' },
      ],
      [
        'sensor.ubuntu_server_temperature',
        'sensor',
        'Ubuntu server temperature',
        () => wave('ubtemp', now, 41, 58),
        { unit_of_measurement: '°C', device_class: 'temperature' },
      ],
      [
        'sensor.ubuntu_server_network_throughput_in',
        'sensor',
        'Ubuntu server network throughput in',
        () => wave('ubnet', now, 0.2, 85, 4 * MIN),
        { unit_of_measurement: 'Mbit/s', device_class: 'data_rate' },
      ],
    ],
  ],
  [
    'slzb',
    'SLZB-06P10',
    'SMLIGHT',
    'SLZB-06P10',
    [
      [
        'device_tracker.slzb_06p10',
        'device_tracker',
        'SLZB-06P10',
        'home',
        { source_type: 'router' },
      ],
      [
        'sensor.slzb_06p10_core_temperature',
        'sensor',
        'SLZB-06P10 core temperature',
        () => wave('slzb', now, 34, 41),
        { unit_of_measurement: '°C', device_class: 'temperature' },
      ],
    ],
  ],
  [
    'pve',
    'Proxmox node',
    'Proxmox',
    'Proxmox VE',
    [
      [
        'sensor.pve_cpu_used',
        'sensor',
        'pve CPU used',
        () => wave('pvecpu', now, 10, 55),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.pve_memory_used',
        'sensor',
        'pve memory used',
        () => wave('pvemem', now, 60, 78),
        { unit_of_measurement: '%' },
      ],
      [
        'binary_sensor.pve_status',
        'binary_sensor',
        'pve status',
        'on',
        { device_class: 'running' },
      ],
    ],
  ],
  [
    'pihole',
    'Pi-hole',
    'Pi-hole',
    'Pi-hole',
    [
      [
        'binary_sensor.pi_hole_status',
        'binary_sensor',
        'Pi-hole status',
        'on',
        { device_class: 'running' },
      ],
      ['sensor.pi_hole_dns_queries_today', 'sensor', 'Pi-hole DNS queries today', 12840, {}],
    ],
  ],
  [
    'ups',
    'Rack UPS',
    'APC',
    'Smart-UPS 1500',
    [
      [
        'sensor.ups_battery_charge',
        'sensor',
        'UPS battery charge',
        100,
        { unit_of_measurement: '%', device_class: 'battery' },
      ],
      [
        'sensor.ups_load',
        'sensor',
        'UPS load',
        () => wave('upsl', now, 22, 31),
        { unit_of_measurement: '%' },
      ],
      [
        'sensor.ups_battery_runtime',
        'sensor',
        'UPS battery runtime',
        2640,
        { unit_of_measurement: 's', device_class: 'duration' },
      ],
      [
        'sensor.ups_input_voltage',
        'sensor',
        'UPS input voltage',
        229.4,
        { unit_of_measurement: 'V', device_class: 'voltage' },
      ],
      ['sensor.ups_status', 'sensor', 'UPS status', 'Online', {}],
      [
        'sensor.ups_power',
        'sensor',
        'UPS power',
        () => wave('upsw', now, 290, 340),
        { unit_of_measurement: 'W', device_class: 'power' },
      ],
    ],
  ],
  [
    'pdu',
    'Rack PDU',
    'Generic',
    'Smart PDU',
    [
      ['switch.rack_pdu_outlet_1', 'switch', 'Rack PDU outlet 1', 'on', {}],
      ['switch.rack_pdu_outlet_2', 'switch', 'Rack PDU outlet 2', 'on', {}],
      [
        'sensor.rack_pdu_power',
        'sensor',
        'Rack PDU power',
        () => wave('pdup', now, 310, 380),
        { unit_of_measurement: 'W', device_class: 'power' },
      ],
      [
        'sensor.rack_pdu_energy',
        'sensor',
        'Rack PDU energy',
        412.7,
        { unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' },
      ],
    ],
  ],
  [
    'esp',
    'Rack fan controller',
    'Espressif',
    'ESP32 ESPHome',
    [
      [
        'sensor.rack_fan_controller_fan_speed',
        'sensor',
        'Rack fan controller fan speed',
        1240,
        { unit_of_measurement: 'rpm' },
      ],
      [
        'sensor.rack_fan_controller_rack_temperature',
        'sensor',
        'Rack fan controller rack temperature',
        () => wave('rackt', now, 27, 33),
        { unit_of_measurement: '°C', device_class: 'temperature' },
      ],
    ],
  ],
  [
    'door',
    'Rack door contact',
    'Aqara',
    'MCCGQ11LM',
    [['binary_sensor.rack_door', 'binary_sensor', 'Rack door', 'off', { device_class: 'door' }]],
  ],
  [
    'led',
    'Rack LED strip',
    'WLED',
    'WLED ESP32',
    [
      [
        'light.rack_led',
        'light',
        'Rack LED',
        'on',
        {
          rgb_color: [90, 150, 255],
          brightness: 200,
          color_temp_kelvin: 3200,
          supported_color_modes: ['rgb', 'color_temp'],
          effect: 'Solid',
        },
      ],
    ],
  ],
];

/** The integration of every entity of a device (one per device, as in a real registry: a platform that differs inside a device would make the import wizard's name guesses read another device's word). */
const PLATFORM = {
  udm: 'unifi',
  usw: 'unifi',
  truenas: 'truenas',
  ubuntu: 'systemmonitor',
  slzb: 'zha',
  pve: 'proxmoxve',
  pihole: 'pi_hole',
  ups: 'nut',
  pdu: 'mqtt',
  esp: 'esphome',
  door: 'zha',
  led: 'wled',
};

/** Adds the homelab to a fake home: states, devices, registry entries and an area `homelab`. */
export function addHomelab(home) {
  const now = Date.now();
  let n = 95000;
  if (!home.areas.some((a) => a.area_id === 'homelab'))
    home.areas.push({
      area_id: 'homelab',
      name: 'Homelab',
      floor_id: home.floors[0]?.floor_id ?? null,
      picture: null,
      aliases: [],
      icon: null,
      labels: [],
    });
  home.areaEntities?.set?.('homelab', []);
  for (const [slug, name, manufacturer, model, entities] of DEVICES(now)) {
    const id = `dev_homelab_${slug}`;
    home.devices.push({ id, name, area_id: 'homelab', manufacturer, model, disabled_by: null });
    for (const [entityId, domain, friendly, state, attrs] of entities) {
      const spec = {
        id: entityId,
        domain,
        name: friendly,
        n: n++,
        options: null,
        device: id,
        area: 'homelab',
        deviceClass: attrs.device_class,
        kind: null,
      };
      home.specs.push(spec);
      const read = () => String(typeof state === 'function' ? state() : state);
      home.states.set(entityId, {
        entity_id: entityId,
        state: read(),
        attributes: { friendly_name: friendly, ...attrs },
        last_changed: iso(now - (entityId === 'binary_sensor.rack_door' ? 3 : 20) * 60 * MIN),
        last_updated: iso(now - MIN),
        context: { id: `01LAB${spec.n}` },
      });
      home.areaEntities?.get?.('homelab')?.push(entityId);
      home.registry.push({
        entity_id: entityId,
        id: u01(entityId).toString(16).slice(2, 34),
        device_id: id,
        area_id: null,
        platform: PLATFORM[slug] ?? 'mqtt',
        name: null,
        original_name: friendly,
        device_class: null,
        original_device_class: attrs.device_class ?? null,
        disabled_by: null,
        hidden_by: null,
        entity_category: null,
        unique_id: `lab-${entityId}`,
        labels: [],
        options: {},
      });
    }
  }
}
