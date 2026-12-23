// What an entity id alone says about an entity: its domain, a readable name, and the device class and unit a Home Assistant sensor of that name usually has. Used when
// only a list of ids is known (the committed stand-in list, the preview page), never when Home Assistant's own states are available. Pure, no dependency.

const SENSOR_RULES = [
  [/_(temperature|temp)$/, 'temperature', '°C'],
  [/_humidity$/, 'humidity', '%'],
  [/_pressure$/, 'pressure', 'hPa'],
  [/_(energy_cost|cost)$/, 'monetary', 'EUR'],
  [/(_energy|_energy_total)$/, 'energy', 'kWh'],
  [/_(power|current_power)$/, 'power', 'W'],
  [/battery(_level)?$/, 'battery', '%'],
  [/_co2$/, 'carbon_dioxide', 'ppm'],
  [/_illuminance$/, 'illuminance', 'lx'],
];

const BINARY_RULES = [
  [/_window(_contact)?$/, 'window'],
  [/_(door|contact)$/, 'door'],
  [/_(occupancy|presence|occupancy_occupancy)$/, 'occupancy'],
  [/_motion$/, 'motion'],
  [/_(leak|water_leak|flood)$|_leak$/, 'moisture'],
  [/_vibration(_vibration)?$/, 'vibration'],
  [/_running$/, 'running'],
  [/_smoke$/, 'smoke'],
];

/** "bathroom_switch_left" becomes "Bathroom switch left". */
export const humanize = (objectId) => {
  const words = objectId
    .replace(/^0x[0-9a-f]+_/, '')
    .replaceAll('_', ' ')
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** `{ id, domain, object, name, device_class, unit }` for an entity id; explicit values (a friendly name, a class, a unit) win over the guesses. */
export function inferEntity(id, explicit = {}) {
  const [domain, object] = id.split('.');
  let device_class = '';
  let unit = '';
  if (domain === 'sensor') {
    const rule = SENSOR_RULES.find(([re]) => re.test(object));
    if (rule) [, device_class, unit] = rule;
  } else if (domain === 'binary_sensor') {
    device_class = BINARY_RULES.find(([re]) => re.test(object))?.[1] ?? '';
  }
  return {
    id,
    domain,
    object,
    name: explicit.name || humanize(object),
    device_class: explicit.device_class || device_class,
    unit: explicit.unit || unit,
  };
}
