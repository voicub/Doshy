import { attrText, domainOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import { isOpen, isOpeningEntity } from '@/features/lovelace/domain/lovelace-misc-state.utils';

// What the status chips of doshy-hero count: people home, lights on, open doors and windows, the alarm state. Pure.

export type HeroCounts = {
  people: number;
  peopleTotal: number;
  lights: number;
  lightsTotal: number;
  doors: number;
  doorsTotal: number;
};

type Subset = { lights?: readonly string[]; doors?: readonly string[]; people?: readonly string[] };

const pick = (states: HassStates, prefix: string, only?: readonly string[]): HassEntity[] =>
  only?.length
    ? only.flatMap((id) => (states[id] ? [states[id]] : []))
    : Object.keys(states)
        .filter((id) => id.startsWith(prefix))
        .map((id) => states[id]);

/** People at home, lights on and open doors (binary door, window and garage sensors and such covers) with their totals; `only` limits each count to listed entities. */
export function heroCounts(states: HassStates, only: Subset = {}): HeroCounts {
  const people = pick(states, 'person.', only.people);
  const lights = pick(states, 'light.', only.lights);
  const doors = only.doors?.length
    ? pick(states, '', only.doors)
    : Object.values(states).filter(isOpeningEntity);
  return {
    people: people.filter((p) => p.state === 'home').length,
    peopleTotal: people.length,
    lights: lights.filter((l) => l.state === 'on').length,
    lightsTotal: lights.length,
    doors: doors.filter(isOpen).length,
    doorsTotal: doors.length,
  };
}

/** A cheap text that changes when anything a hero card shows changes, so it repaints on those updates only. */
export const countsSignature = (
  c: HeroCounts,
  extra: readonly (string | undefined)[] = [],
): string =>
  `${c.people}/${c.peopleTotal}|${c.lights}/${c.lightsTotal}|${c.doors}/${c.doorsTotal}|${extra.join('|')}`;

export type AlarmTone = 'safe' | 'alert' | 'warn' | 'idle';
export type AlarmInfo = { label: string; tone: AlarmTone; icon: string };

const ALARM_WORDS: Record<string, AlarmInfo> = {
  disarmed: { label: 'Disarmed', tone: 'idle', icon: 'mdi:shield-off' },
  armed_home: { label: 'Armed home', tone: 'safe', icon: 'mdi:shield-home' },
  armed_away: { label: 'Armed away', tone: 'safe', icon: 'mdi:shield-lock' },
  armed_night: { label: 'Armed night', tone: 'safe', icon: 'mdi:shield-moon' },
  armed_vacation: { label: 'Armed vacation', tone: 'safe', icon: 'mdi:shield-airplane' },
  armed_custom_bypass: { label: 'Armed', tone: 'safe', icon: 'mdi:shield-check' },
  pending: { label: 'Pending', tone: 'warn', icon: 'mdi:shield-alert' },
  arming: { label: 'Arming', tone: 'warn', icon: 'mdi:shield-sync' },
  disarming: { label: 'Disarming', tone: 'warn', icon: 'mdi:shield-sync' },
  triggered: { label: 'Triggered', tone: 'alert', icon: 'mdi:bell-ring' },
};

/** The alarm panel state in words with a tone (colour) and an icon; unknown and unavailable are idle. */
export function alarmInfo(st: HassEntity | undefined): AlarmInfo {
  if (!st) return { label: '', tone: 'idle', icon: 'mdi:shield-off' };
  return (
    ALARM_WORDS[st.state] ?? {
      label: st.state === 'unavailable' ? 'Unavailable' : st.state.replaceAll('_', ' '),
      tone: 'idle',
      icon: 'mdi:shield-off',
    }
  );
}

/** The first entity of a domain (id order), optionally of one device class: what a chip shows when the config names none. */
export function firstOf(
  states: HassStates,
  domain: string,
  deviceClass?: string,
): string | undefined {
  return Object.keys(states)
    .filter(
      (id) =>
        domainOf(id) === domain &&
        (!deviceClass || attrText(states[id], 'device_class') === deviceClass),
    )
    .sort()[0];
}
