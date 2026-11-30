// Extra fake entities for the shape cards (pie, bar, radar, treemap): power per device, energy per room, scores for a radar, and attribute maps.
export function shapeFamilyStates(st) {
  const power = (id, name, w) =>
    st(`sensor.${id}`, w, { friendly_name: name, unit_of_measurement: 'W', device_class: 'power' });
  const kwh = (id, name, v) =>
    st(`sensor.${id}`, v, {
      friendly_name: name,
      unit_of_measurement: 'kWh',
      device_class: 'energy',
    });
  const pct = (id, name, v) =>
    st(`sensor.${id}`, v, { friendly_name: name, unit_of_measurement: '%' });
  return [
    power('fridge_power', 'Fridge', 95),
    power('tv_power', 'TV', 140),
    power('oven_power', 'Oven', 1850),
    power('washer_power', 'Washer', 420),
    power('lights_power', 'Lights', 180),
    power('router_power', 'Router', 14),
    power('office_power', 'Office', 260),
    power('dishwasher_power', 'Dishwasher', 60),
    kwh('kitchen_energy', 'Kitchen', 4.8),
    kwh('living_energy', 'Living room', 6.2),
    kwh('bedroom_energy', 'Bedroom', 2.1),
    kwh('office_energy', 'Office', 3.4),
    kwh('garage_energy', 'Garage', 1.2),
    pct('score_comfort', 'Comfort', 82),
    pct('score_air', 'Air quality', 64),
    pct('score_light', 'Light', 71),
    pct('score_noise', 'Quiet', 55),
    pct('score_energy', 'Efficiency', 90),
    pct('score_security', 'Security', 76),
    pct('disk_used', 'Disk', 71),
    pct('cpu_load', 'CPU', 38),
    pct('mem_used', 'Memory', 86),
    pct('battery_phone', 'Phone', 23),
    st('sensor.rooms_energy', '17.7', {
      friendly_name: 'Energy by room',
      unit_of_measurement: 'kWh',
      breakdown: { kitchen: 4.8, living_room: 6.2, bedroom: 2.1, office: 3.4, garage: 1.2 },
      devices: [
        { name: 'Oven', value: 5.4, group: 'Kitchen' },
        { name: 'Fridge', value: 2.3, group: 'Kitchen' },
        { name: 'TV', value: 3.1, group: 'Living room' },
        { name: 'Lights', value: 1.9, group: 'Living room' },
        { name: 'PC', value: 2.6, group: 'Office' },
        { name: 'Lamp', value: 0.8, group: 'Office' },
      ],
    }),
  ];
}
