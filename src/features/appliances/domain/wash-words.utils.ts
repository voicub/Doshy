// What the laundry UI says and colours: the words for a state, a time and a duration, the badge, the colour, the glance and the finish note. Pure.
import {
  ACTIVE,
  ENDED,
  type WashDevice,
  type WashKind,
  type WashState,
  type WashTone,
} from './washdata.utils';
import type { WashView } from './wash-view.utils';

const VERB: Record<WashKind, string> = {
  washer: 'Washing',
  dryer: 'Drying',
  dishwasher: 'Washing up',
  pump: 'Pumping',
  other: 'Running',
};
const LOAD: Record<WashKind, string> = {
  washer: 'laundry',
  dryer: 'laundry',
  dishwasher: 'dishes',
  pump: 'load',
  other: 'load',
};
export const KIND_LABEL: Record<WashKind, string> = {
  washer: 'Washing machine',
  dryer: 'Dryer',
  dishwasher: 'Dishwasher',
  pump: 'Pump',
  other: 'Appliance',
};
/** Short names for the glance chip. */
const KIND_SHORT: Record<WashKind, string> = {
  washer: 'Washer',
  dryer: 'Dryer',
  dishwasher: 'Dishwasher',
  pump: 'Pump',
  other: 'Appliance',
};

/** Plain words for a WashData state. `kind` picks the verb ("Drying") and what is inside ("Dishes still inside"). */
function stateWords(state: string, kind: WashKind = 'washer'): string {
  switch (state) {
    case 'running':
      return VERB[kind];
    case 'starting':
      return 'Starting';
    case 'paused':
      return 'Paused';
    case 'user_paused':
      return 'Paused by you';
    case 'ending':
      return 'Almost done';
    case 'finished':
      return 'Finished';
    case 'clean':
      return `${LOAD[kind][0].toUpperCase()}${LOAD[kind].slice(1)} still inside`;
    case 'anti_wrinkle':
      return 'Tumbling (anti-wrinkle)';
    case 'delay_wait':
      return 'Waiting for its start time';
    case 'force_stopped':
      return 'Stopped';
    case 'interrupted':
      return 'Interrupted';
    case 'idle':
      return 'Idle';
    case 'off':
      return 'Off';
    default:
      return 'Not reporting';
  }
}

/** "58 min", "1 h 05 min" (a length of time). */
export function durationWords(min: number): string {
  const m = Math.round(min);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** "32 min left", "1 h 05 min left", "Finishing". */
export function remainingWords(min: number): string {
  return !Number.isFinite(min) || Math.round(min) < 1 ? 'Finishing' : `${durationWords(min)} left`;
}
const shortRemaining = (min: number) => remainingWords(min).replace(/ left$/, '');

const clock = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
/** "ready about 21:45". */
export const readyAbout = (t: number) => `ready about ${clock(t)}`;

export const wordsOf = (v: WashView): string => stateWords(v.state, v.kind); // the card, the list rows and the badges all say it this way

/** The list row: "Washing - 32 min left", "Finished - laundry inside", "Paused", "Idle". */
export function rowWords(v: WashView): string {
  if (v.state === 'clean') return `Finished - ${LOAD[v.kind]} inside`;
  if (v.phase === 'running' && v.remainingMin !== undefined && v.state !== 'ending')
    return `${wordsOf(v)} - ${remainingWords(v.remainingMin)}`;
  return wordsOf(v);
}

export type WashBadge = {
  title: string;
  sub?: string;
  pct?: number;
  tone: WashTone;
  /** worth a pulse and never hidden: laundry waiting, or a problem */ attention: boolean;
  /** nothing to read: the scene may shrink it to a status dot (idle, off, plain finished) */ calm: boolean;
};

/** The marker over the appliance in the 3D scene: `Washing 45%  32 min`, `Done`, `Laundry inside` (pulsing), `Paused`, `Interrupted`. */
export function badgeOf(v: WashView): WashBadge {
  const b = badgeCore(v);
  return { ...b, calm: b.tone === 'muted' || v.state === 'finished' };
}

function badgeCore(v: WashView): Omit<WashBadge, 'calm'> {
  const pct = v.progress !== undefined && v.phase !== 'done' ? Math.round(v.progress) : undefined;
  const left = v.remainingMin !== undefined ? shortRemaining(v.remainingMin) : undefined;
  switch (v.state) {
    case 'starting':
    case 'running':
      return {
        title: stateWords(v.state, v.kind),
        sub:
          [pct !== undefined ? `${pct}%` : '', left ?? ''].filter(Boolean).join('  ') || undefined,
        pct,
        tone: 'run',
        attention: false,
      };
    case 'ending':
      return { title: 'Almost done', pct, tone: 'run', attention: false };
    case 'paused':
    case 'user_paused':
      return {
        title: v.state === 'paused' ? 'Paused' : 'Paused by you',
        sub:
          [pct !== undefined ? `${pct}%` : '', left ?? ''].filter(Boolean).join('  ') || undefined,
        pct,
        tone: 'paused',
        attention: false,
      };
    case 'delay_wait':
      return { title: 'Waiting', sub: 'for its start time', tone: 'paused', attention: false };
    case 'finished':
      return { title: 'Done', tone: 'done', attention: false };
    case 'clean':
      return {
        title: `${LOAD[v.kind][0].toUpperCase()}${LOAD[v.kind].slice(1)} inside`,
        sub: 'still in',
        tone: 'done',
        attention: true,
      };
    case 'anti_wrinkle':
      return { title: 'Tumbling', sub: 'anti-wrinkle', tone: 'done', attention: false };
    case 'interrupted':
    case 'force_stopped':
      return { title: stateWords(v.state, v.kind), tone: 'problem', attention: true };
    case 'idle':
      return { title: 'Idle', tone: 'muted', attention: false };
    case 'off':
      return { title: 'Off', tone: 'muted', attention: false };
    default:
      return { title: 'No reading', tone: 'muted', attention: false };
  }
}

/** The one-line form of the badge, for screen readers and tooltips: "Washing 45%  32 min". */
export const badgeLine = (v: WashView): string => {
  const b = badgeOf(v);
  return [b.title, b.sub].filter(Boolean).join(' ');
};

export const WASH_COLOR: Record<WashTone, string> = {
  run: '#5ad7ff',
  paused: '#ffb020',
  done: '#43d17a',
  problem: '#ff5a4a',
  muted: '#8a98a3',
};
const RUN_TINT: Partial<Record<WashKind, string>> = { dryer: '#ffb066', dishwasher: '#4aa3ff' };

/** The colour of the glow and marker: blue while it works (orange for a dryer), amber paused, green done, red problem, grey idle. */
export const washColor = (v: WashView): string => {
  const tone = badgeOf(v).tone;
  return tone === 'run' ? (RUN_TINT[v.kind] ?? WASH_COLOR.run) : WASH_COLOR[tone];
};

// ---- glance and notifications --------------------------------------------------------------------------------------------------------------

export type Glance = { label: string; text: string; entity: string; tone: WashTone };

/** A chip's worth of news: "Washer 32 min" while it runs, "Dishwasher done" when the load is waiting to be unloaded. Nothing for an idle appliance. */
export function glanceOf(v: WashView, entity: string): Glance | undefined {
  const label = KIND_SHORT[v.kind] === 'Appliance' ? v.name : KIND_SHORT[v.kind];
  if (v.loadInside) return { label, text: `${label} done`, entity, tone: 'done' };
  if (v.state === 'ending') return { label, text: `${label} almost done`, entity, tone: 'run' };
  if (v.phase === 'paused') return { label, text: `${label} paused`, entity, tone: 'paused' };
  if (v.running)
    return {
      label,
      text:
        v.remainingMin !== undefined
          ? `${label} ${shortRemaining(v.remainingMin)}`
          : `${label} running`,
      entity,
      tone: 'run',
    };
  return undefined;
}

/** A cycle has just ended: the last reading was a cycle under way and this one is done. Reloading the page (no earlier reading) never counts. */
export const cycleEnded = (prev: WashState | undefined, next: WashState): boolean =>
  !!prev && ACTIVE.includes(prev) && ENDED.includes(next);

/** What the "it finished" toast says. */
export function finishNote(v: WashView): { title: string; message: string } {
  const what = LOAD[v.kind];
  return {
    title: `${v.name} is done`,
    message: v.loadInside
      ? `The ${what} is waiting to be taken out.`
      : v.state === 'anti_wrinkle'
        ? 'It is tumbling to keep the creases out.'
        : 'The cycle has finished.',
  };
}

// ---- what a device provides ------------------------------------------------------------------------------------------------------------------

const PROVIDES: [label: string, suffixes: string[]][] = [
  ['State', ['state']],
  ['Progress', ['progress']],
  ['Time left', ['time_remaining']],
  ['Program', ['program', 'current_phase']],
  ['Power', ['current_power']],
  ['Last cycle', ['last_cycle_duration', 'last_cycle_energy', 'last_cycle_cost']],
  ['Totals', ['cycle_count', 'energy_total']],
  ['Maintenance', ['maintenance_due']],
  ['Pause', ['pause_cycle', 'resume_cycle']],
  ['Force end', ['force_end_cycle']],
  ['Mark unloaded', ['mark_unloaded']],
  ['Program choice', ['cycle_program']],
];

/** The short list of what linking a device gives the dashboard ("State", "Time left", "Pause"...), for the little chips in the inspector. Only what exists is listed. */
export function washProvides(dev: WashDevice): string[] {
  const have = new Set(dev.entities.map((e) => e.slice(e.indexOf('.') + dev.base.length + 2))); // "sensor.<base>_state" -> "state"
  return PROVIDES.filter(([, suffixes]) => suffixes.some((s) => have.has(s))).map(
    ([label]) => label,
  );
}
