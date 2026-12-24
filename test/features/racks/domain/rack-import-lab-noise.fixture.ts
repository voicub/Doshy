// What surrounds the UniFi home lab and is NOT rack equipment (synthetic, shaped like the real integrations): cameras, an access point, WLAN and firewall rule devices, a Zigbee
// bridge, an energy meter, a smart plug in the lab area and a phone. The importer must offer none of them as ticked equipment.
import { diag, r, type Dev } from './rack-import-lab-kit.fixture';

const UNIFI = { maker: 'Ubiquiti Networks', platform: 'unifi' };
const WLAN = (id: string, name: string): Dev => ({
  id,
  name,
  ...UNIFI,
  model: 'UniFi WLAN',
  rows: [diag(`sensor.${name.toLowerCase().replace(/\W+/g, '_')}`, name)],
});

export const NOISE: Dev[] = [
  {
    id: 'd_cam',
    name: 'Front',
    maker: 'Ubiquiti',
    model: 'G5 Bullet',
    platform: 'unifiprotect',
    rows: [
      r('binary_sensor.front_motion', 'Motion'),
      r('camera.front_high_resolution_channel', 'High resolution channel'),
      diag('sensor.front_storage_used', 'Storage used'),
      diag('sensor.front_disk_write_rate', 'Disk write rate'),
    ],
  },
  {
    id: 'd_ap',
    name: '1st floor U6+',
    ...UNIFI,
    model: 'UAPL6',
    rows: [
      diag('device_tracker.1st_floor_u6'),
      diag('sensor.1st_floor_u6_uptime', 'Uptime'),
      diag('sensor.1st_floor_u6_state', 'State'),
      diag('sensor.1st_floor_u6_cpu_utilization', 'CPU utilization'),
      diag('sensor.1st_floor_u6_memory_utilization', 'Memory utilization'),
    ],
  },
  WLAN('d_wlan', 'Housey IoT'),
  {
    id: 'd_unifi_rules',
    name: 'UniFi Network',
    ...UNIFI,
    model: 'UniFi Network',
    rows: [
      r('switch.unifi_network_block_social_media', 'Block social media'),
      r('switch.unifi_network_housey_iot', 'Housey IoT'),
    ],
  },
  {
    id: 'd_z2m',
    name: 'Zigbee2MQTT Bridge',
    maker: 'Zigbee2MQTT',
    model: 'Bridge',
    platform: 'mqtt',
    rows: [
      r('binary_sensor.zigbee2mqtt_bridge_connection_state', 'Connection state'),
      r('switch.zigbee2mqtt_bridge_permit_join', 'Permit join'),
    ],
  },
  {
    id: 'd_meter',
    name: 'House power',
    model: 'Smart Zigbee energy meter 80A din rail',
    platform: 'mqtt',
    rows: [
      r('switch.house_power', 'House power'),
      r('sensor.house_power_power', 'Power'),
      r('sensor.house_power_voltage', 'Voltage'),
    ],
  },
  {
    id: 'd_plug',
    name: 'Homelab plug',
    model: 'Generic',
    area: 'homelab',
    platform: 'tasmota',
    rows: [
      r('switch.homelab_plug', 'Homelab plug'),
      r('sensor.homelab_plug_power', 'Power'),
      r('sensor.homelab_plug_rssi', 'RSSI'),
    ],
  },
  {
    id: 'd_phone',
    name: 'Pixel',
    maker: 'Google',
    model: 'Pixel 9',
    platform: 'mobile_app',
    rows: [r('device_tracker.pixel', 'Pixel'), r('sensor.pixel_battery_level', 'Battery level')],
  },
];
