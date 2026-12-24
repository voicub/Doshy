// The live side of a piece of rack equipment: what each linked Home Assistant entity IS (`entityRole`), the three chips of its device row (`readoutOf`), its LED
// (`statusOf`), how busy it looks (`activityOf`) and whether its fan spins (`fanSpinning`). Pure: states and the clock come in, nothing is read, logged or kept.
// A missing, unavailable or unknown reading never counts and never throws.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import {
  GAP,
  celsiusOf,
  clamp01,
  fmt,
  linkedIds,
  lower,
  mbitOf,
  minutesOf,
  numberOf,
  spanText,
  wattsOf,
  wordsOf,
  type Linked,
  type Reading,
  type States,
} from './rack-reading.utils';
import {
  CLASS_ROLE,
  LED,
  OFF_STATES,
  PORT_WORDS,
  POE_BUDGET_WORDS,
  PROBLEM_CLASSES,
  PROBLEM_STATES,
  ROLE_WORDS,
  SWITCH_DOMAINS,
  UNITS,
  type EntityRole,
  type RackStatus,
} from './rack-role-words.constants';

export type { EntityRole, RackStatus } from './rack-role-words.constants';

export type ChipLevel = 'ok' | 'warn' | 'bad' | 'idle';
export type Chip = { id: string; label: string; text: string; level: ChipLevel };

export const MAX_CHIPS = 3;
/** A device drawing more than this is awake: its fan turns (a rough number, rack gear idles well above it). */
export const FAN_IDLE_W = 10;
/** Warm and hot, in Celsius, for the chip colour. */
export const TEMP_WARN_C = 55;
export const TEMP_BAD_C = 70;

/** True when a sensor is a PoE reading (named "poe" twice, or "poe" with a budget word). */
function isPoeSensor(idWords: readonly string[]): boolean {
  const poe = idWords.filter((w) => w === 'poe').length;
  return poe >= 2 || (poe === 1 && idWords.some((w) => POE_BUDGET_WORDS.includes(w)));
}

/**
 * What a linked entity is, from its domain, device class, unit and then the words of its id and name (rack-role-words.constants.ts).
 * A unit decides before a word does, so `sensor.pve_cpu_temperature` (a temperature) is not a CPU load. `state` is the thing's own up/down reading.
 */
export function entityRole(id: string, st?: Reading): EntityRole {
  const domain = domainOf(id);
  const idWords = wordsOf(id.slice(domain.length + 1));
  const poe = isPoeSensor(idWords);
  if (domain === 'fan') return 'fan';
  if (SWITCH_DOMAINS.includes(domain))
    return idWords.some((w) => PORT_WORDS.includes(w)) || poe ? 'port' : 'state';
  if (domain !== 'sensor') return 'other';

  const words = new Set([...idWords, ...wordsOf(st?.attributes?.friendly_name ?? '')]);
  const cls = lower(st?.attributes?.device_class ?? '');
  const unit = lower(st?.attributes?.unit_of_measurement ?? '');
  if (cls === 'energy' || UNITS.energy.includes(unit)) return 'other';
  if (CLASS_ROLE[cls] === 'temperature' || [...UNITS.celsius, ...UNITS.fahrenheit].includes(unit))
    return 'temperature';
  if (CLASS_ROLE[cls] === 'power' || UNITS.watts.includes(unit)) return poe ? 'poe' : 'power';
  if (UNITS.rpm.includes(unit)) return 'fan';
  if (CLASS_ROLE[cls] === 'traffic' || UNITS.traffic.test(unit)) return 'traffic';
  if (poe) return 'poe';
  if (words.has('ups') && words.has('level')) return 'battery'; // "Smart-UPS 1500 Level": the charge
  const byWord = ROLE_WORDS.find((r) => r.words.some((w) => words.has(w)));
  if (byWord) return byWord.role;
  return CLASS_ROLE[cls] ?? 'other';
}

const levelOf = (n: number, warn: number, bad: number): ChipLevel =>
  n >= bad ? 'bad' : n >= warn ? 'warn' : 'ok';

/** Which readings a kind of gear shows first. Roles it has no entity for are skipped; at most `MAX_CHIPS` are shown. */
const CHIP_ORDER: Readonly<Record<string, readonly EntityRole[]>> = {
  default: [
    'power',
    'temperature',
    'cpu',
    'port',
    'memory',
    'disk',
    'poe',
    'fan',
    'uptime',
    'battery',
    'runtime',
    'load',
  ],
  server: ['cpu', 'temperature', 'power', 'memory', 'disk', 'uptime', 'fan'],
  nas: ['disk', 'temperature', 'cpu', 'power', 'memory', 'uptime', 'fan'],
  switch: ['port', 'poe', 'power', 'temperature', 'cpu', 'uptime'],
  router: ['port', 'cpu', 'temperature', 'power', 'memory', 'uptime'],
  ups: ['battery', 'runtime', 'load', 'power'],
  pdu: ['power', 'temperature'],
  pi: ['temperature', 'cpu', 'memory', 'power'],
};

const LABEL: Record<string, string> = {
  power: 'Power',
  temperature: 'Temp',
  cpu: 'CPU',
  memory: 'Memory',
  disk: 'Disk',
  port: 'Ports',
  poe: 'PoE',
  fan: 'Fan',
  uptime: 'Uptime',
  battery: 'Battery',
  runtime: 'Runtime',
  load: 'Load',
};

type Entry = { id: string; st: Reading; role: EntityRole };

function chipFor(role: EntityRole, mine: readonly Entry[], now: number): Chip | undefined {
  const of = mine.filter((e) => e.role === role);
  const label = LABEL[role];
  if (!label) return undefined;
  if (role === 'port') {
    const ports = of.filter(
      (e) =>
        ['binary_sensor', 'switch'].includes(domainOf(e.id)) &&
        ['on', 'off'].includes(lower(e.st.state)),
    );
    if (!ports.length) return undefined;
    const up = ports.filter((e) => lower(e.st.state) === 'on').length;
    return { id: ports[0].id, label, text: `${up}/${ports.length} up`, level: up ? 'ok' : 'warn' };
  }
  for (const { id, st } of of) {
    const chip = chipOf(role, id, st, label, now);
    if (chip) return chip;
  }
  return undefined;
}

function chipOf(
  role: EntityRole,
  id: string,
  st: Reading,
  label: string,
  now: number,
): Chip | undefined {
  const n = role === 'uptime' ? uptimeMs(st, now) : numberOf(st);
  if (n === undefined) return undefined;
  const unit = st.attributes?.unit_of_measurement ?? '';
  const pct = unit === '%';
  const chip = (text: string, level: ChipLevel): Chip => ({ id, label, text, level });
  switch (role) {
    case 'power':
    case 'poe': {
      const w = wattsOf(st) ?? 0;
      return chip(w >= 1000 ? `${fmt(w / 1000)} kW` : `${fmt(w)} W`, w > 0 ? 'ok' : 'idle');
    }
    case 'temperature': {
      const c = celsiusOf(st) ?? 0;
      return chip(`${fmt(c)} °C`, levelOf(c, TEMP_WARN_C, TEMP_BAD_C));
    }
    case 'cpu':
    case 'load':
      return chip(
        `${fmt(n)}${pct ? '%' : unit ? ` ${unit}` : ''}`,
        pct ? levelOf(n, role === 'cpu' ? 75 : 80, 90) : 'ok',
      );
    case 'memory':
    case 'disk':
      return chip(
        `${fmt(n)}${pct ? '%' : unit ? ` ${unit}` : ''}`,
        pct ? levelOf(n, 85, 95) : 'ok',
      );
    case 'fan':
      return chip(`${fmt(n)} rpm`, n > 0 ? 'ok' : 'idle');
    case 'battery':
      return chip(`${fmt(n)}%`, n <= 15 ? 'bad' : n <= 40 ? 'warn' : 'ok');
    case 'runtime': {
      const min = minutesOf(st) ?? 0;
      return chip(spanText(min * 60_000), min < 5 ? 'bad' : min < 10 ? 'warn' : 'ok');
    }
    case 'uptime':
      return chip(spanText(n), 'ok');
    default:
      return undefined;
  }
}

/** Uptime in ms: a duration sensor (seconds, minutes ...) or the boot time a timestamp sensor holds. */
function uptimeMs(st: Reading, now: number): number | undefined {
  if (lower(st.attributes?.device_class ?? '') === 'timestamp') {
    const t = Date.parse(st.state);
    return Number.isFinite(t) && t <= now ? now - t : undefined;
  }
  const min = minutesOf(st);
  return min === undefined || min < 0 ? undefined : min * 60_000;
}

/**
 * The mini live readout of a device row: at most three chips picked from the linked entities by what they are, in the order that suits the kind of gear
 * (`def.gear.role`). `now` is the clock (ms) for uptime sensors that hold a boot time.
 */
export function readoutOf(
  item: Linked,
  def: Pick<Def, 'gear'> | undefined,
  states: States,
  now: number = Date.now(),
  limit: number = MAX_CHIPS,
): Chip[] {
  const mine: Entry[] = [];
  for (const id of linkedIds(item)) {
    const st = states[id];
    if (st) mine.push({ id, st, role: entityRole(id, st) });
  }
  const order = CHIP_ORDER[def?.gear?.role ?? 'default'] ?? CHIP_ORDER.default;
  const chips: Chip[] = [];
  for (const role of order) {
    const chip = chipFor(role, mine, now);
    if (chip) chips.push(chip);
    if (chips.length >= limit) break;
  }
  return chips;
}

/**
 * The LED state from the primary entity: a tracker at home, a connectivity sensor or a switch that is on is `on`; off or not_home is `off`;
 * a problem sensor that is on, an update waiting, or an error-like state is `problem`; unavailable, unknown or no entity is `unknown`.
 */
export function statusOf(item: Pick<Item, 'entity'>, states: States): RackStatus {
  const st = item.entity ? states[item.entity] : undefined;
  if (!st || typeof st.state !== 'string') return 'unknown';
  const s = lower(st.state);
  if (GAP.includes(s)) return 'unknown';
  if (PROBLEM_STATES.includes(s)) return 'problem';
  const flag = PROBLEM_CLASSES.includes(lower(st.attributes?.device_class ?? ''));
  switch (domainOf(st.entity_id)) {
    case 'binary_sensor':
      return s === 'on'
        ? flag
          ? 'problem'
          : 'on'
        : s === 'off'
          ? flag
            ? 'on'
            : 'off'
          : 'unknown';
    case 'device_tracker':
      return s === 'home' ? 'on' : 'off';
    case 'update':
      return s === 'on' ? 'problem' : 'on';
    case 'switch':
    case 'input_boolean':
    case 'light':
    case 'fan':
      return s === 'on' ? 'on' : 'off';
    default:
      return OFF_STATES.includes(s) ? 'off' : 'on';
  }
}

/** The class a status LED carries (rack-role-words.constants.ts `LED` holds the colour token and whether it is dashed). */
export const ledClass = (status: RackStatus): string => LED[status].class;

/** 1 Gbit/s of traffic reads as fully busy; the scale is logarithmic so a trickle still shows. */
const BUSY_MBIT = 1000;

/** How busy the gear looks, 0..1: the busiest of its linked traffic and CPU sensors; 0 when it links none. */
export function activityOf(item: Linked, states: States): number {
  let best = 0;
  for (const id of linkedIds(item)) {
    const st = states[id];
    if (!st) continue;
    const role = entityRole(id, st);
    if (role === 'traffic') {
      const mbit = mbitOf(st);
      if (mbit !== undefined)
        best = Math.max(
          best,
          clamp01(Math.log10(1 + Math.max(0, mbit)) / Math.log10(1 + BUSY_MBIT)),
        );
    } else if (role === 'cpu') {
      const n = numberOf(st);
      if (n !== undefined && st.attributes?.unit_of_measurement === '%')
        best = Math.max(best, clamp01(n / 100));
    }
  }
  return best;
}

/** True when a linked fan reads above zero rpm, a `fan.*` entity is on, or a linked power reading is above idle. */
export function fanSpinning(item: Linked, states: States): boolean {
  return linkedIds(item).some((id) => {
    const st = states[id];
    if (!st) return false;
    const role = entityRole(id, st);
    if (role === 'fan')
      return domainOf(id) === 'fan' ? lower(st.state) === 'on' : (numberOf(st) ?? 0) > 0;
    return role === 'power' && (wattsOf(st) ?? 0) > FAN_IDLE_W;
  });
}
