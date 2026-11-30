import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';

// What colour a state of an entity gets on a timeline, and its words. Pure.

export type StateKind = 'active' | 'neutral' | 'unavailable' | 'other';
const ACTIVE: Record<string, true> = {
  on: true,
  open: true,
  home: true,
  playing: true,
  active: true,
  detected: true,
  running: true,
  charging: true,
  heating: true,
  heat: true,
  cooling: true,
  cool: true,
  armed_home: true,
  armed_away: true,
  armed_night: true,
  motion: true,
  occupied: true,
  wet: true,
  unlocked: true,
  opening: true,
  above_horizon: true,
  true: true,
};
const NEUTRAL: Record<string, true> = {
  off: true,
  closed: true,
  not_home: true,
  away: true,
  idle: true,
  standby: true,
  locked: true,
  docked: true,
  disarmed: true,
  clear: true,
  stopped: true,
  dry: true,
  below_horizon: true,
  closing: true,
  false: true,
  paused: true,
  none: true,
};
const GONE: Record<string, true> = { unavailable: true, unknown: true, '': true };

export function stateKind(state: string): StateKind {
  const s = state.toLowerCase();
  if (GONE[s]) return 'unavailable';
  if (ACTIVE[s]) return 'active';
  if (NEUTRAL[s]) return 'neutral';
  return 'other';
}

/** Colours for states whose meaning is a colour. */
const NAMED: Record<string, string> = {
  heat: '#ff8a3d',
  heating: '#ff8a3d',
  cool: '#4aa8ff',
  cooling: '#4aa8ff',
  paused: '#ffb34a',
  unlocked: '#ffb34a',
  drying: '#6fd6c4',
  fan_only: '#9bb0c8',
};
const PALETTE = [
  '#4aa8ff',
  '#ffb34a',
  '#7bd88f',
  '#c78bff',
  '#ff7a8a',
  '#5ad1d1',
  '#d6c455',
  '#8f9bff',
];
const hashOf = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export type StatePaint = { fill: string; hatched: boolean };
export type StatePaintInput = {
  /** colour maps, most specific first (a lane's own, then the card's) */ maps: readonly (
    Readonly<Record<string, unknown>> | undefined
  )[];
  /** the colour of active states (the Look accent, or what the segment style sets) */ active: string;
  neutral: string;
};

/** The paint of a state: a configured colour (lane map, then card map), else the default of its kind: active states take `active`, neutral states `neutral`, unavailable ones are hatched, any other state gets a stable colour of its own. */
export function statePaint(state: string, i: StatePaintInput): StatePaint {
  for (const m of i.maps) {
    const raw = m?.[state] ?? m?.[state.toLowerCase()];
    if (typeof raw === 'string' && raw) {
      const c = colorValue(raw);
      if (c) return { fill: c, hatched: false };
    }
  }
  const s = state.toLowerCase();
  const kind = stateKind(s);
  if (kind === 'unavailable') return { fill: i.neutral, hatched: true };
  if (NAMED[s]) return { fill: NAMED[s], hatched: false };
  if (kind === 'active') return { fill: i.active, hatched: false };
  if (kind === 'neutral') return { fill: i.neutral, hatched: false };
  return { fill: PALETTE[hashOf(s) % PALETTE.length], hatched: false };
}

/** `not_home` -> `Not home`: a state in words when Home Assistant's own wording is not available. */
export const stateWords = (state: string): string => {
  const t = state.replaceAll('_', ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Unknown';
};
