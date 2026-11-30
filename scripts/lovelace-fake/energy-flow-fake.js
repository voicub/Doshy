// Fake sensors and Energy dashboard preferences for the doshy-energy-flow and doshy-power-now scenarios (one set of power sensors per situation, ids sensor.ef_<situation>_<node>_power; power sensors all end in _power so the fake history gives them a power shape).

const W = (st, id, name, v, unit = 'W') =>
  st(`${id}_power`, v, {
    friendly_name: name,
    unit_of_measurement: unit,
    device_class: 'power',
    state_class: 'measurement',
  });

/** Situations: watts per node. Grid positive = import, battery positive = discharge. */
export const EFLOW_SITUATIONS = {
  day: { solar: 3800, grid: -1900, battery: -500, home: 1400, soc: 62, ev: 0, hp: 540, wh: 0 },
  night: { grid: 400, battery: 500, home: 900, soc: 41, ev: 0, hp: 540, wh: 0 },
  cloudy: { solar: 300, grid: 2600, battery: 0, home: 2900, soc: 12, ev: 0, hp: 1200, wh: 1800 },
  ev: {
    solar: 5200,
    grid: 3400,
    battery: 0,
    home: 8600,
    soc: 80,
    ev: 7400,
    evsoc: 54,
    hp: 0,
    wh: 0,
  },
  export: { solar: 6100, grid: -5400, home: 700 },
  dis: { solar: 0, grid: 0, battery: 2100, home: 2100, soc: 77, hp: 0 },
};

export function eflowStates(st) {
  const out = [];
  for (const [key, v] of Object.entries(EFLOW_SITUATIONS)) {
    const id = (n) => `sensor.ef_${key}_${n}`;
    if (v.solar !== undefined) out.push(W(st, id('solar'), 'Solar', v.solar));
    if (v.grid !== undefined) out.push(W(st, id('grid'), 'Grid', v.grid));
    if (v.battery !== undefined) out.push(W(st, id('battery'), 'Battery', v.battery));
    if (v.soc !== undefined)
      out.push(
        st(id('soc'), v.soc, {
          friendly_name: 'Battery level',
          unit_of_measurement: '%',
          device_class: 'battery',
        }),
      );
    out.push(W(st, id('home'), 'Home', v.home));
    if (v.ev !== undefined) out.push(W(st, id('ev'), 'EV charger', v.ev));
    if (v.evsoc !== undefined)
      out.push(
        st(id('evsoc'), v.evsoc, {
          friendly_name: 'Car',
          unit_of_measurement: '%',
          device_class: 'battery',
        }),
      );
    if (v.hp !== undefined) out.push(W(st, id('hp'), 'Heat pump', v.hp));
    if (v.wh !== undefined) out.push(W(st, id('wh'), 'Water heater', v.wh));
  }
  out.push(
    W(st, 'sensor.ef_kw_solar', 'Solar (kW sensor)', 3.8, 'kW'),
    W(st, 'sensor.ef_kw_home', 'Home (kW sensor)', 1.4, 'kW'),
    W(st, 'sensor.ef_inv_grid', 'Grid (inverted)', -400),
    W(st, 'sensor.ef_inv_bat', 'Battery (inverted)', -500),
    W(st, 'sensor.ef_export_only', 'Grid export only', 1900),
    W(st, 'sensor.ef_import_only', 'Grid import only', 0),
    W(st, 'sensor.ef_charge_only', 'Battery charge only', 500),
    W(st, 'sensor.ef_discharge_only', 'Battery discharge only', 0),
    st('sensor.ef_gone', 'unavailable', { friendly_name: 'Gone', unit_of_measurement: 'W' }),
    st('sensor.ef_energy_not_power', '812.4', {
      friendly_name: 'Energy not power',
      unit_of_measurement: 'kWh',
      device_class: 'energy',
    }),
  );
  const devs = [
    ['Oven', 1900],
    ['Dryer', 310],
    ['Dishwasher', 0],
    ['Fridge', 85],
    ['Washer', 420],
    ['Office', 140],
    ['Pool pump', 750],
    ['TV', 95],
  ];
  devs.forEach(([name, w], i) => out.push(W(st, `sensor.ef_dev${i + 1}`, name, w)));
  return out;
}

/** `?prefs=eflow`: Energy dashboard preferences in the current shape, with power sensors (stat_rate) and prices. `?prefs=eflowstats`: only energy statistics (power comes from statistics). */
export function eflowPrefs(kind) {
  if (kind === 'eflowstats') {
    return {
      energy_sources: [
        { type: 'solar', stat_energy_from: 'sensor.solar_energy' },
        {
          type: 'grid',
          stat_energy_from: 'sensor.grid_import',
          stat_energy_to: 'sensor.grid_export',
          stat_cost: null,
          entity_energy_price: null,
          number_energy_price: 0.27,
          stat_compensation: null,
          entity_energy_price_export: null,
          number_energy_price_export: 0.08,
        },
      ],
      device_consumption: [{ stat_consumption: 'sensor.pattern_energy', name: 'Pattern' }],
    };
  }
  return {
    energy_sources: [
      {
        type: 'solar',
        stat_energy_from: 'sensor.solar_energy',
        stat_rate: 'sensor.ef_day_solar_power',
        config_entry_solar_forecast: null,
      },
      {
        type: 'grid',
        stat_energy_from: 'sensor.grid_import',
        stat_energy_to: 'sensor.grid_export',
        stat_rate: 'sensor.ef_day_grid_power',
        stat_cost: null,
        entity_energy_price: 'sensor.electricity_price',
        number_energy_price: null,
        stat_compensation: null,
        entity_energy_price_export: null,
        number_energy_price_export: 0.08,
      },
      {
        type: 'battery',
        stat_energy_from: 'sensor.battery_out',
        stat_energy_to: 'sensor.battery_in',
        stat_rate: 'sensor.ef_day_battery_power',
        stat_soc: 'sensor.ef_day_soc',
        capacity: 10.5,
      },
    ],
    device_consumption: [
      { stat_consumption: 'sensor.dev1_energy', name: 'Oven', stat_rate: 'sensor.ef_dev1_power' },
      { stat_consumption: 'sensor.dev2_energy', name: 'Dryer', stat_rate: 'sensor.ef_dev2_power' },
      { stat_consumption: 'sensor.dev4_energy', name: 'Fridge', stat_rate: 'sensor.ef_dev4_power' },
      { stat_consumption: 'sensor.dev5_energy', stat_rate: 'sensor.ef_dev5_power' },
    ],
  };
}
