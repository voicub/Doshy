// A SYNTHETIC UniFi home lab shaped like a real Home Assistant registry (ids, names, platforms, makers, models and areas as the integrations create them; every state value is
// invented): a UniFi switch, a Dream Machine Pro seen twice (UniFi Network and UniFi Protect), a SLZB coordinator seen twice, a Proxmox host entered twice with its virtual
// machines, a Dell tracker of that host, a UPS that only exists as two phone app sensors and a rack LED strip. The things around it that are NOT rack equipment are in
// rack-import-lab-noise.fixture.ts. `TEMPLATE_REGISTRY` is the same home as a token that is not an admin sees it (areas only: no devices, makers or platforms).
import {
  cfg,
  diag,
  r,
  registryOf,
  sfx,
  statesOf,
  templateOf,
  type Dev,
  type Row,
} from './rack-import-lab-kit.fixture';
import { NOISE } from './rack-import-lab-noise.fixture';

const PVE_NODE: Row[] = [
  diag('binary_sensor.thor_status', 'Status'),
  diag('binary_sensor.thor_backup_status', 'Backup status'),
  cfg('button.thor_restart', 'Restart'),
  cfg('button.thor_shut_down', 'Shut down'),
  cfg('button.thor_start_all', 'Start all'),
  cfg('button.thor_stop_all', 'Stop all'),
  diag('sensor.thor_cpu_usage', 'CPU usage'),
  diag('sensor.thor_max_cpu', 'Max CPU'),
  diag('sensor.thor_disk_usage', 'Disk usage'),
  diag('sensor.thor_max_disk_usage', 'Max disk usage'),
  diag('sensor.thor_memory_usage', 'Memory usage'),
  diag('sensor.thor_max_memory_usage', 'Max memory usage'),
  diag('sensor.thor_memory_usage_percentage', 'Memory usage percentage'),
  diag('sensor.thor_uptime', 'Uptime'),
  r('sensor.thor_status', 'Status'),
  diag('sensor.thor_last_backup', 'Last backup'),
  diag('sensor.thor_backup_duration', 'Backup duration'),
];

const pveVm = (stem: string): Row[] => [
  diag(`binary_sensor.${stem}_status`, 'Status'),
  cfg(`button.${stem}_start`, 'Start'),
  cfg(`button.${stem}_stop`, 'Stop'),
  cfg(`button.${stem}_hibernate`, 'Suspend'),
  cfg(`button.${stem}_create_snapshot`, 'Create snapshot'),
  diag(`sensor.${stem}_max_cpu`, 'Max CPU'),
  diag(`sensor.${stem}_cpu_usage`, 'CPU usage'),
  diag(`sensor.${stem}_memory_usage_percentage`, 'Memory usage percentage'),
  diag(`sensor.${stem}_uptime`, 'Uptime'),
  diag(`sensor.${stem}_disk_usage`, 'Disk usage'),
  diag(`sensor.${stem}_network_input`, 'Network input'),
  diag(`sensor.${stem}_network_output`, 'Network output'),
  r(`sensor.${stem}_status`, 'Status'),
];

const UNIFI = { maker: 'Ubiquiti Networks', platform: 'unifi' };
const udm = (
  id: string,
  name: string,
  over: Pick<Dev, 'platform' | 'rows'> & Partial<Dev>,
): Dev => ({
  id,
  name,
  area: 'homelab',
  ...over,
});
/** The devices of the lab without the noise around it; the homelab fixture builds on them. */
export const CORE: Dev[] = [
  udm('d_udm_protect', 'Dream Machine Professional', {
    maker: 'Ubiquiti',
    model: 'UDM Pro',
    platform: 'unifiprotect',
    rows: [
      diag('sensor.dream_machine_professional_uptime', 'Uptime'),
      diag('sensor.dream_machine_professional_storage_utilization', 'Storage utilization'),
      diag('sensor.dream_machine_professional_recording_capacity', 'Recording capacity'),
      r('sensor.dream_machine_professional_cpu_utilization', 'CPU utilization', 'diagnostic', true),
      cfg('switch.dream_machine_professional_analytics_enabled', 'Analytics enabled'),
      r('alarm_control_panel.dream_machine_professional_alarm_manager', 'Alarm Manager'),
    ],
  }),
  udm('d_udm_network', 'Dream Machine Professional', {
    ...UNIFI,
    model: 'UDMPRO',
    rows: [
      diag('device_tracker.dream_machine_professional'),
      diag('sensor.dream_machine_professional_uptime_2', 'Uptime'),
      diag('sensor.dream_machine_professional_state', 'State'),
      diag('sensor.dream_machine_professional_cpu_utilization_2', 'CPU utilization'),
      diag('sensor.dream_machine_professional_memory_utilization_2', 'Memory utilization'),
      diag('sensor.dream_machine_professional_uplink_mac', 'Uplink MAC'),
      cfg('button.dream_machine_professional_restart', 'Restart'),
      cfg('update.dream_machine_professional', 'Firmware'),
    ],
  }),
  {
    id: 'd_usw',
    name: 'USW-24-PoE',
    ...UNIFI,
    model: 'USL24PB',
    rows: [
      diag('device_tracker.usw_24_poe'),
      diag('sensor.usw_24_poe_uptime', 'Uptime'),
      diag('sensor.usw_24_poe_uplink_mac', 'Uplink MAC'),
      diag('sensor.usw_24_poe_state', 'State'),
      diag('sensor.usw_24_poe_cpu_utilization', 'CPU utilization'),
      diag('sensor.usw_24_poe_memory_utilization', 'Memory utilization'),
      cfg('button.usw_24_poe_restart', 'Restart'),
      cfg('update.usw_24_poe', 'Firmware'),
    ],
  },
  {
    id: 'd_slzb',
    name: 'SLZB-06P10',
    maker: 'SMLIGHT',
    model: 'SLZB-06p10',
    area: 'office',
    platform: 'smlight',
    rows: [
      diag('binary_sensor.slzb_06p10_ethernet', 'Ethernet'),
      diag('binary_sensor.slzb_06p10_vpn', 'VPN'),
      diag('binary_sensor.slzb_06p10_wi_fi', 'Wi-Fi'),
      diag('binary_sensor.slzb_06p10_internet', 'Internet'),
      diag('sensor.slzb_06p10_core_chip_temp', 'Core chip temp'),
      diag('sensor.slzb_06p10_zigbee_chip_temp', 'Zigbee chip temp'),
      diag('sensor.slzb_06p10_ram_usage', 'RAM usage'),
      diag('sensor.slzb_06p10_core_uptime', 'Core uptime'),
      diag('sensor.slzb_06p10_zigbee_type', 'Zigbee type'),
      cfg('switch.slzb_06p10_disable_leds', 'Disable LEDs'),
      cfg('update.slzb_06p10_core_firmware', 'Core firmware'),
    ],
  },
  {
    id: 'd_slzb_net',
    name: 'SLZB-06P10',
    platform: 'unifi',
    rows: [
      diag('device_tracker.slzb_06p10'),
      r('sensor.slzb_06p10_link_speed', 'Link speed', 'diagnostic', true),
    ],
  },
  {
    id: 'd_thor',
    name: 'thor',
    model: 'Node',
    area: 'office',
    platform: 'proxmoxve',
    rows: PVE_NODE,
  },
  {
    id: 'd_thor_2',
    name: 'thor',
    model: 'Node',
    area: 'office',
    platform: 'proxmoxve',
    rows: sfx(PVE_NODE, '_2'),
  },
  {
    id: 'd_thor_dell',
    name: 'Thor',
    maker: 'Dell Inc.',
    platform: 'unifi',
    rows: [diag('device_tracker.ubuntu_server')],
  },
  {
    id: 'd_thor_empty',
    name: 'Thor',
    platform: 'unifi',
    rows: [r('sensor.thor_link_speed', 'Link speed', 'diagnostic', true)],
  },
  {
    id: 'd_vm_a',
    name: 'Nasty',
    model: 'VM',
    area: 'office',
    platform: 'proxmoxve',
    rows: pveVm('nasty'),
  },
  {
    id: 'd_vm_a_2',
    name: 'Nasty',
    model: 'VM',
    area: 'office',
    platform: 'proxmoxve',
    rows: sfx(pveVm('nasty'), '_2'),
  },
  {
    id: 'd_vm_b',
    name: 'ha.thor.housey.ro',
    model: 'VM',
    platform: 'proxmoxve',
    rows: pveVm('ha_thor_housey_ro'),
  },
  {
    id: 'd_laptop',
    name: 'AIRNOVAX',
    maker: 'Apple',
    model: 'Mac15,13',
    platform: 'mobile_app',
    rows: [
      diag('device_tracker.voicus_laptop'),
      r('sensor.voicus_laptop_internal_battery_level', 'Internal battery level'),
      r('sensor.voicus_laptop_storage', 'Storage'),
      r(
        'sensor.airnovax_smart_ups_1500_fw_653_18_i_usb_fw_7_3_level',
        'Smart-UPS 1500 FW:653.18.I USB FW:7.3 Level',
      ),
      r(
        'sensor.airnovax_smart_ups_1500_fw_653_18_i_usb_fw_7_3_state',
        'Smart-UPS 1500 FW:653.18.I USB FW:7.3 State',
      ),
    ],
  },
  {
    id: 'd_rack_light',
    name: 'Rack light',
    maker: 'Gledopto',
    model: 'Zigbee LED Controller RGBW (pro)',
    platform: 'mqtt',
    rows: [
      r('light.rack_light'),
      cfg('select.rack_light_power_on_behavior', 'Power-on behavior'),
      cfg('update.rack_light', 'Firmware'),
    ],
  },
];

const DEVICES: Dev[] = [...CORE, ...NOISE];

export const UNIFI_LAB_REGISTRY = registryOf(DEVICES);
export const UNIFI_LAB_STATES = statesOf(DEVICES);
export const TEMPLATE_REGISTRY = templateOf(DEVICES);
