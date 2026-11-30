// Fake long-term statistics for the energy statistics cards (doshy-energy-bars, doshy-energy-sankey): a believable household, hour by hour. Solar follows the sun and the weather of
// the day, the home has morning and evening peaks, a 5 kWh battery charges from surplus solar and covers the evening, the grid fills the rest and takes the surplus. Deterministic.
// Ids: sensor.estats_<name>. Special ones: estats_reset_* (raw meter that resets, no change field), estats_odd_* (negative, missing and NaN rows), estats_wh_* (a Wh sensor).

const HOUR = 3600e3;
const frac = (x) => x - Math.floor(x);
const dayStartOf = (t) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const bump = (h, c, w) => Math.exp(-((h - c) ** 2) / (2 * w * w));

const MODEL_NAMES = [
  'solar',
  'import',
  'export',
  'battery_out',
  'battery_in',
  'hp',
  'dryer',
  'ev',
  'fridge',
];
export const ESTATS_NAMES = [
  ...MODEL_NAMES,
  'wh_solar',
  'reset_import',
  'odd_import',
  'nodata_solar',
];
const LABELS = {
  solar: 'Solar production',
  import: 'Grid import',
  export: 'Grid export',
  battery_out: 'Battery discharge',
  battery_in: 'Battery charge',
  hp: 'Heat pump',
  dryer: 'Dryer',
  ev: 'EV charger',
  fridge: 'Fridge',
  wh_solar: 'Solar (Wh meter)',
  reset_import: 'Grid import (resetting meter)',
  odd_import: 'Grid import (odd data)',
  nodata_solar: 'Solar (no data)',
};

/** The sensors, as the household family helpers make them (`st` builds one entity). */
export function estatsStates(st) {
  return ESTATS_NAMES.map((n) =>
    st(`sensor.estats_${n}`, 1234.5, {
      friendly_name: LABELS[n],
      unit_of_measurement: n.startsWith('wh_') ? 'Wh' : 'kWh',
      device_class: 'energy',
      state_class: 'total_increasing',
    }),
  );
}

/** The Energy dashboard preferences of this household (served for `?prefs=estats`). */
export function estatsPrefs() {
  const id = (n) => `sensor.estats_${n}`;
  return {
    energy_sources: [
      { type: 'solar', stat_energy_from: id('solar') },
      {
        type: 'grid',
        flow_from: [{ stat_energy_from: id('import'), number_energy_price: 0.28 }],
        flow_to: [{ stat_energy_to: id('export'), number_energy_price: 0.09 }],
      },
      { type: 'battery', stat_energy_from: id('battery_out'), stat_energy_to: id('battery_in') },
    ],
    device_consumption: [
      { stat_consumption: id('hp'), name: 'Heat pump' },
      { stat_consumption: id('dryer'), name: 'Dryer' },
      { stat_consumption: id('ev'), name: 'EV charger' },
      { stat_consumption: id('fridge'), name: 'Fridge' },
    ],
  };
}
const dayCache = new Map();
/** 24 hourly records (kWh) of one local day. */
function modelDay(dayStart) {
  if (dayCache.has(dayStart)) return dayCache.get(dayStart);
  const d = new Date(dayStart);
  const doy = (dayStart - new Date(d.getFullYear(), 0, 0).getTime()) / 86400e3;
  const season = 0.55 + 0.45 * Math.cos(((doy - 172) / 365) * 2 * Math.PI); // summer high
  const cloud = 0.3 + 0.7 * frac(Math.sin(Math.floor(dayStart / 86400e3) * 12.9898) * 43758.5453);
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  const evDay = frac(Math.sin(Math.floor(dayStart / 86400e3) * 4.1414) * 9301.7) > 0.55;
  const dryerDay = frac(Math.sin(Math.floor(dayStart / 86400e3) * 7.77) * 1234.5) > 0.5;
  let soc = 0.25; // of 5 kWh
  const rows = [];
  for (let h = 0; h < 24; h++) {
    const sun = Math.max(0, Math.sin(((h - 5.5) / 14.5) * Math.PI)) ** 1.4;
    const solar = 4.6 * sun * season * cloud;
    const hp = (0.25 + 0.55 * (1 - season)) * (0.6 + 0.4 * bump(h, 7, 3) + 0.5 * bump(h, 20, 3));
    const dryer = dryerDay && (weekend ? h === 11 || h === 12 : h === 19 || h === 20) ? 1.1 : 0;
    const ev = evDay && h >= 1 && h <= 4 ? 2.4 : 0;
    const fridge = 0.06;
    const other =
      0.18 +
      0.55 * bump(h, 7.3, 1.2) * (weekend ? 0.6 : 1) +
      0.95 * bump(h, 19.2, 1.7) +
      0.2 * bump(h, 12.5, 2);
    const home = hp + dryer + ev + fridge + other;
    let batteryIn = 0;
    let batteryOut = 0;
    const surplus = Math.max(0, solar - home);
    const need = Math.max(0, home - solar);
    if (surplus > 0) batteryIn = Math.min(surplus, 1.6, (1 - soc) * 5);
    else batteryOut = Math.min(need, 1.8, soc * 5);
    soc = Math.max(0, Math.min(1, soc + (batteryIn - batteryOut) / 5));
    rows.push({
      solar,
      import: Math.max(0, need - batteryOut),
      export: Math.max(0, surplus - batteryIn),
      battery_out: batteryOut,
      battery_in: batteryIn,
      hp,
      dryer,
      ev,
      fridge,
    });
  }
  dayCache.set(dayStart, rows);
  return rows;
}

const hourValue = (name, t) => modelDay(dayStartOf(t))[new Date(t).getHours()][name];

/** Statistics rows of a period grain (hour, day, month) between two times, like `recorder/statistics_during_period`. */
export function estatsRows(id, from, to, period) {
  const name = id.replace('sensor.estats_', '');
  if (name === 'nodata_solar') return [];
  const base = name.startsWith('wh_')
    ? name.slice(3)
    : name.startsWith('reset_') || name.startsWith('odd_')
      ? name.slice(name.indexOf('_') + 1)
      : name;
  const unitK = name.startsWith('wh_') ? 1000 : 1;
  const now = Date.now();
  const rows = [];
  let sum = 1000;
  let state = 5000;
  const first =
    period === 'hour'
      ? Math.floor(from / HOUR) * HOUR
      : period === 'day'
        ? dayStartOf(from)
        : new Date(new Date(from).getFullYear(), new Date(from).getMonth(), 1).getTime();
  const next = (t) =>
    period === 'hour'
      ? t + HOUR
      : period === 'day'
        ? dayStartOf(t + 1.5 * 86400e3)
        : new Date(new Date(t).getFullYear(), new Date(t).getMonth() + 1, 1).getTime();
  let n = 0;
  for (let t = first; t < to && t < now; t = next(t), n++) {
    const end = next(t);
    let v = 0;
    for (let s = t; s < Math.min(end, now); s += HOUR) v += hourValue(base, s);
    sum += v;
    state += v;
    const row = {
      start: t,
      end,
      change: v * unitK,
      sum: sum * unitK,
      state: state * unitK,
      mean: v,
      min: v,
      max: v,
    };
    if (name.startsWith('reset_')) {
      delete row.change;
      delete row.sum;
      if (n === 9) state = v; // the meter restarts from zero here
      row.state = state;
    }
    if (name.startsWith('odd_')) {
      if (n % 11 === 3) row.change = -2;
      else if (n % 11 === 6) delete row.change;
      else if (n % 11 === 8) row.change = Number.NaN;
    }
    rows.push(row);
  }
  return rows;
}

export const isEstats = (id) => id.startsWith('sensor.estats_');
