// Synthetic entities for the humidifier card scenarios: a dehumidifier drying, idle, off and unavailable, a humidifier, one with no modes, a plain switch, and the companion sensors of
// a smart plug. All values are made up; none comes from a real home.

const dry = (extra = {}) => ({
  friendly_name: 'Office dehumidifier',
  device_class: 'dehumidifier',
  min_humidity: 30,
  max_humidity: 80,
  humidity: 50,
  current_humidity: 63,
  action: 'drying',
  mode: 'normal',
  available_modes: ['normal', 'auto', 'boost', 'sleep'],
  supported_features: 1,
  ...extra,
});

export function humidifierFamilyStates(st) {
  return [
    st('humidifier.dehum_drying', 'on', dry()),
    st(
      'humidifier.dehum_idle',
      'on',
      dry({ friendly_name: 'Bathroom dehumidifier', current_humidity: 47, action: 'idle' }),
    ),
    st(
      'humidifier.dehum_off',
      'off',
      dry({ friendly_name: 'Cellar dehumidifier', current_humidity: 58, action: 'off' }),
    ),
    st('humidifier.dehum_gone', 'unavailable', { friendly_name: 'Garage dehumidifier' }),
    st(
      'humidifier.dehum_nomodes',
      'on',
      dry({
        friendly_name: 'Hall dehumidifier',
        available_modes: undefined,
        mode: undefined,
        current_humidity: 71,
      }),
    ),
    st('humidifier.wet_on', 'on', {
      friendly_name: 'Bedroom humidifier',
      device_class: 'humidifier',
      min_humidity: 20,
      max_humidity: 70,
      humidity: 45,
      current_humidity: 33,
      action: 'humidifying',
      mode: 'low',
      available_modes: ['low', 'medium', 'high'],
    }),
    st('humidifier.wet_narrow', 'on', {
      friendly_name: 'Nursery humidifier',
      device_class: 'humidifier',
      min_humidity: 40,
      max_humidity: 55,
      humidity: 48,
      current_humidity: 52,
      action: 'idle',
    }),
    st('switch.plug_dehumidifier', 'on', {
      friendly_name: 'Garage dehumidifier plug',
      device_class: 'outlet',
    }),
    st('sensor.dehum_power', '412', {
      friendly_name: 'Dehumidifier power',
      unit_of_measurement: 'W',
      device_class: 'power',
      state_class: 'measurement',
    }),
    st('sensor.dehum_energy', '12.4', {
      friendly_name: 'Dehumidifier energy',
      unit_of_measurement: 'kWh',
      device_class: 'energy',
      state_class: 'total_increasing',
    }),
    st('sensor.dehum_temperature', '21.3', {
      friendly_name: 'Dehumidifier temperature',
      unit_of_measurement: '\u00b0C',
      device_class: 'temperature',
    }),
    st('binary_sensor.dehum_tank', 'off', {
      friendly_name: 'Dehumidifier tank',
      device_class: 'problem',
    }),
    st('binary_sensor.dehum_tank_full', 'on', {
      friendly_name: 'Dehumidifier tank full',
      device_class: 'problem',
    }),
    st('binary_sensor.dehum_connected', 'on', {
      friendly_name: 'Dehumidifier load connected',
      device_class: 'plug',
    }),
    st('sensor.office_room_humidity', '64', {
      friendly_name: 'Office humidity',
      unit_of_measurement: '%',
      device_class: 'humidity',
      state_class: 'measurement',
    }),
    st('switch.dehum_fan', 'on', { friendly_name: 'Dehumidifier fan' }),
  ];
}
