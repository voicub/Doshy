// A synthetic home lab shaped like real entity ids (names only, invented values): a UniFi gateway and switch, a NAS, servers, a UPS from NUT, Proxmox, Pi-hole, a PDU, an ESPHome
// board, a Zigbee coordinator, plus lights, a person, the weather and smart plugs that must NOT become rack equipment.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type {
  HaDevice,
  HaRegEntity,
  HaRegistry,
} from '@/features/twin-sync/domain/twin-registry.model';

export const st = (
  entity_id: string,
  state: string,
  attributes: HAState['attributes'] = {},
): HAState => ({ entity_id, state, attributes });

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

const dev = (id: string, name: string, over: Partial<HaDevice> = {}): HaDevice => ({
  id,
  name,
  areaId: null,
  disabled: false,
  ...over,
});
const reg = (id: string, deviceId: string | null, platform?: string): HaRegEntity => ({
  id,
  deviceId,
  areaId: null,
  ...(platform ? { platform } : {}),
  disabled: false,
  hidden: false,
  category: null,
});

const UDM = [
  st('device_tracker.dream_machine_professional', 'home', {
    friendly_name: 'Dream Machine Professional',
  }),
  st('binary_sensor.dream_machine_professional_wan_port', 'on', { device_class: 'connectivity' }),
  st('binary_sensor.dream_machine_professional_lan_port_1', 'on', { device_class: 'connectivity' }),
  st('binary_sensor.dream_machine_professional_lan_port_2', 'off', {
    device_class: 'connectivity',
  }),
  st('sensor.dream_machine_professional_cpu_utilization', '12', { unit_of_measurement: '%' }),
  st('sensor.dream_machine_professional_memory_utilization', '48', { unit_of_measurement: '%' }),
  st('sensor.dream_machine_professional_temperature', '52', {
    unit_of_measurement: '°C',
    device_class: 'temperature',
  }),
  st('sensor.dream_machine_professional_wan_download', '3.5', { unit_of_measurement: 'MB/s' }),
];

const USW = [
  st('device_tracker.usw_24_poe', 'home', { friendly_name: 'USW 24 PoE' }),
  st('sensor.usw_24_poe_power', '38', { unit_of_measurement: 'W', device_class: 'power' }),
  st('sensor.usw_24_poe_poe_power', '21', { unit_of_measurement: 'W', device_class: 'power' }),
  st('sensor.usw_24_poe_temperature', '44', {
    unit_of_measurement: '°C',
    device_class: 'temperature',
  }),
  ...range(24).map((n) => st(`switch.usw_24_poe_port_${n}_poe`, n % 3 ? 'on' : 'off')),
];

const PDU = [
  ...range(3).map((n) => st(`switch.usp_pdu_pro_outlet_${n}`, 'on')),
  st('sensor.usp_pdu_pro_outlet_1_power', '30', {
    unit_of_measurement: 'W',
    device_class: 'power',
  }),
  st('sensor.usp_pdu_pro_total_power', '95', { unit_of_measurement: 'W', device_class: 'power' }),
];

const UPS = [
  st('sensor.ups_battery_charge', '100', { unit_of_measurement: '%' }),
  st('sensor.ups_load', '23', { unit_of_measurement: '%' }),
  st('sensor.ups_battery_runtime', '1500', { unit_of_measurement: 's' }),
  st('sensor.ups_input_voltage', '231', { unit_of_measurement: 'V' }),
  st('sensor.ups_status', 'OL'),
];

const TRUENAS = [
  st('device_tracker.truenas_installer', 'home', { friendly_name: 'TrueNAS' }),
  st('sensor.truenas_cpu_usage', '9', { unit_of_measurement: '%' }),
  st('sensor.truenas_memory_usage', '61', { unit_of_measurement: '%' }),
  st('sensor.truenas_pool_main_usage', '72', { unit_of_measurement: '%' }),
];

const PVE = [
  st('sensor.pve_cpu_used', '18', { unit_of_measurement: '%' }),
  st('sensor.pve_memory_used', '54', { unit_of_measurement: '%' }),
  st('sensor.pve_disk_used', '33', { unit_of_measurement: '%' }),
];

const PIHOLE = [
  st('switch.pi_hole', 'on', { friendly_name: 'Pi-hole' }),
  st('binary_sensor.pi_hole_status', 'on'),
  st('sensor.pi_hole_dns_queries_today', '4200'),
  st('sensor.pi_hole_ads_blocked_today', '800'),
];

const LAB_BOX = [
  st('sensor.rack_fan_controller_fan_speed', '1800', { unit_of_measurement: 'rpm' }),
  st('sensor.rack_fan_controller_temperature', '31', {
    unit_of_measurement: '°C',
    device_class: 'temperature',
  }),
];

const GARAGE = [
  st('device_tracker.garage_box', 'home', { friendly_name: 'Garage Box' }),
  st('sensor.garage_box_uptime', '86400', { unit_of_measurement: 's' }),
  st('sensor.garage_thermometer_temperature', '12', {
    unit_of_measurement: '°C',
    device_class: 'temperature',
  }),
];

const NOISE = [
  st('light.living_room', 'on'),
  st('person.alex', 'home'),
  st('weather.home', 'sunny'),
  st('media_player.tv', 'off'),
  st('sensor.sun_next_dawn', '2026-01-01T06:00:00+00:00'),
  st('sensor.living_room_temperature', '21', {
    unit_of_measurement: '°C',
    device_class: 'temperature',
  }),
  st('sensor.living_room_humidity', '45', { unit_of_measurement: '%' }),
  st('switch.washing_machine', 'off'),
  st('sensor.washing_machine_power', '0', { unit_of_measurement: 'W', device_class: 'power' }),
  st('switch.office_plug', 'on'),
  st('sensor.office_plug_power', '14', { unit_of_measurement: 'W', device_class: 'power' }),
  st('sensor.bedroom_node_temperature', '20', {
    unit_of_measurement: '°C',
    device_class: 'temperature',
  }),
];

/** A two outlet strip in the lab area: the "outlets with power" rule needs the area and two outlets (a single smart plug is only a guess). */
const LAB_PLUG = [
  st('switch.lab_plug', 'on'),
  st('switch.lab_plug_2', 'on'),
  st('sensor.lab_plug_power', '55', { unit_of_measurement: 'W', device_class: 'power' }),
];

export const STATES: HAState[] = [
  ...UDM,
  ...USW,
  ...PDU,
  ...UPS,
  ...TRUENAS,
  st('device_tracker.ubuntu_server', 'home', { friendly_name: 'Ubuntu Server' }),
  st('device_tracker.slzb_06p10', 'home', { friendly_name: 'SLZB-06P10' }),
  ...PVE,
  ...PIHOLE,
  ...LAB_BOX,
  ...GARAGE,
  ...LAB_PLUG,
  ...NOISE,
];

const ids = (states: readonly HAState[]) => states.map((s) => s.entity_id);

/** The registry knows the UniFi gateway and PDU (maker and model), the lab area devices and where the others sit; the rest has no registry entry. */
export const REGISTRY: HaRegistry = {
  source: 'websocket',
  floors: [],
  areas: [
    { id: 'a_lab', name: 'Homelab', floorId: null },
    { id: 'a_garage', name: 'Garage', floorId: null },
    { id: 'a_bed', name: 'Bedroom', floorId: null },
  ],
  devices: [
    dev('d_udm', 'UniFi Dream Machine Pro', {
      manufacturer: 'Ubiquiti',
      model: 'UDM-Pro',
      areaId: 'a_lab',
    }),
    dev('d_pdu', 'USP PDU Pro', {
      manufacturer: 'Ubiquiti',
      model: 'USP-PDU-Pro',
      areaId: 'a_lab',
    }),
    dev('d_fan', 'Rack fan controller', {
      manufacturer: 'Espressif',
      model: 'ESP32',
      areaId: 'a_lab',
    }),
    dev('d_node', 'Bedroom node', { manufacturer: 'Espressif', model: 'ESP32', areaId: 'a_bed' }),
    dev('d_garage', 'Garage Box', { manufacturer: 'Acme', areaId: 'a_garage' }),
    dev('d_thermo', 'Garage Thermometer', { manufacturer: 'Acme', areaId: 'a_garage' }),
    dev('d_labplug', 'Lab plug', { manufacturer: 'Acme', areaId: 'a_lab' }),
  ],
  entities: [
    ...ids(UDM).map((id) => reg(id, 'd_udm')),
    ...ids(PDU).map((id) => reg(id, 'd_pdu')),
    ...ids(LAB_BOX).map((id) => reg(id, 'd_fan', 'esphome')),
    reg('sensor.bedroom_node_temperature', 'd_node', 'esphome'),
    reg('device_tracker.garage_box', 'd_garage'),
    reg('sensor.garage_box_uptime', 'd_garage'),
    reg('sensor.garage_thermometer_temperature', 'd_thermo'),
    ...ids(LAB_PLUG).map((id) => reg(id, 'd_labplug')),
  ],
};
