// The words the Rack Manager reads off a Home Assistant entity to say what it measures (rack-readout.utils.ts `entityRole`). Data only, so a row can be judged without running anything.
// Words are whole, lower case, cut at everything that is not a letter or a digit (`sensor.usw_24_poe_temperature` -> usw, 24, poe, temperature).

export type EntityRole =
  | 'power'
  | 'temperature'
  | 'cpu'
  | 'memory'
  | 'disk'
  | 'uptime'
  | 'port'
  | 'poe'
  | 'fan'
  | 'battery'
  | 'runtime'
  | 'load'
  | 'traffic'
  | 'state'
  | 'other';

/** What names a network port (a link light on a router or switch). */
export const PORT_WORDS: readonly string[] = ['port', 'ports', 'lan', 'wan', 'sfp', 'ethernet'];

/**
 * Words that decide a sensor's role when its unit and device class did not. First row with a hit wins, so the order is the tie break:
 * `battery_runtime` is a runtime (not a battery), `cpu_load` is a CPU (not a UPS load), `port_1_rx` is traffic (not a port).
 * `poe` is not here: a switch called "USW 24 PoE" would make every one of its sensors a PoE one. See `isPoeSensor`.
 */
export const ROLE_WORDS: readonly { role: EntityRole; words: readonly string[] }[] = [
  { role: 'uptime', words: ['uptime', 'boot', 'booted'] },
  { role: 'runtime', words: ['runtime'] },
  { role: 'cpu', words: ['cpu', 'processor'] },
  { role: 'memory', words: ['memory', 'ram', 'mem'] },
  { role: 'disk', words: ['disk', 'storage', 'ssd', 'hdd', 'nvme', 'pool', 'volume'] },
  { role: 'battery', words: ['battery', 'charge'] },
  { role: 'load', words: ['load'] },
  { role: 'fan', words: ['fan', 'rpm'] },
  {
    role: 'traffic',
    words: ['throughput', 'traffic', 'bandwidth', 'download', 'upload', 'rx', 'tx'],
  },
  { role: 'port', words: PORT_WORDS },
  { role: 'temperature', words: ['temp', 'temperature'] },
  { role: 'power', words: ['power', 'watts', 'wattage'] },
  { role: 'state', words: ['status', 'state', 'online', 'connected', 'connectivity'] },
];

/** A PoE reading is named "poe" twice (the device's own name and the reading's: `usw_24_poe_poe_power`) or says what part of the budget it is. */
export const POE_BUDGET_WORDS: readonly string[] = [
  'budget',
  'consumption',
  'used',
  'draw',
  'total',
];

/** Domains whose entities say on or off (the device itself, a port, an outlet). Everything else numeric is a `sensor`. */
export const SWITCH_DOMAINS: readonly string[] = [
  'binary_sensor',
  'switch',
  'device_tracker',
  'input_boolean',
];

/** Units (lower case) per family. A unit decides before any word does. */
export const UNITS: {
  celsius: readonly string[];
  fahrenheit: readonly string[];
  watts: readonly string[];
  energy: readonly string[];
  rpm: readonly string[];
  /** `B/s`, `kB/s`, `MB/s`, `Mbit/s`, `Gbps` ... */
  traffic: RegExp;
} = {
  celsius: ['°c', 'c'],
  fahrenheit: ['°f', 'f'],
  watts: ['w', 'kw', 'mw'],
  energy: ['wh', 'kwh', 'mwh'],
  rpm: ['rpm'],
  traffic: /^[kmgt]?i?(b|bit|byte|bytes|bits)(\/s|ps)$/,
};

/** Device classes that settle a role on their own. */
export const CLASS_ROLE: Readonly<Record<string, EntityRole>> = {
  temperature: 'temperature',
  power: 'power',
  battery: 'battery',
  data_rate: 'traffic',
};

/** Device classes of a binary sensor where "on" means something is wrong (the LED goes amber), not that the thing is up. */
export const PROBLEM_CLASSES: readonly string[] = [
  'problem',
  'safety',
  'tamper',
  'smoke',
  'gas',
  'moisture',
  'heat',
  'cold',
  'battery',
];

/** States that mean a device reports a fault, whatever its domain (a UPS status "OB" is on battery, "LB" low battery, "RB" replace battery). */
export const PROBLEM_STATES: readonly string[] = [
  'error',
  'fault',
  'faulty',
  'failed',
  'failure',
  'problem',
  'alarm',
  'critical',
  'degraded',
  'ob',
  'lb',
  'rb',
  'fsd',
];

/** States of a plain sensor (a status text) that mean the device is switched off or gone. */
export const OFF_STATES: readonly string[] = [
  'off',
  'offline',
  'standby',
  'shutdown',
  'down',
  'not_home',
];

/** The LED of a device row. Class names for the presentation layer to style; no hex here. */
export type RackStatus = 'on' | 'off' | 'problem' | 'unknown';
export const LED: Readonly<
  Record<RackStatus, { class: string; color: 'green' | 'grey' | 'amber'; dashed: boolean }>
> = {
  on: { class: 'rack-led-on', color: 'green', dashed: false },
  off: { class: 'rack-led-off', color: 'grey', dashed: false },
  problem: { class: 'rack-led-problem', color: 'amber', dashed: false },
  unknown: { class: 'rack-led-unknown', color: 'grey', dashed: true },
};
