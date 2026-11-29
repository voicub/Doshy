// What one WashData appliance is doing right now, read off its entities: state, phase, progress, program, time left, power, the last cycle, the totals and which controls it offers. Pure.
import { toWatts } from '@/features/devices/domain/running.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  kindOf,
  nameOf,
  numberOf,
  present,
  STATES,
  textOf,
  washdataAt,
  washEntityId,
  type States,
  type WashKind,
  type WashPhase,
  type WashState,
} from './washdata.utils';

type WashControls = {
  pause?: string;
  resume?: string;
  forceEnd?: string;
  markUnloaded?: string;
  program?: string;
};
type WashCycle = {
  minutes?: number;
  kwh?: number;
  cost?: number;
  currency?: string;
  startedAt?: number;
};

export type WashView = {
  base: string;
  name: string;
  kind: WashKind;
  state: WashState;
  phase: WashPhase;
  /** Working right now: starting or running. Drums turn only while this is true. */
  running: boolean;
  /** A cycle is under way: running, the end wait, or paused. */
  inCycle: boolean;
  program?: string;
  phaseName?: string;
  progress?: number;
  remainingMin?: number;
  elapsedMin?: number;
  totalMin?: number;
  powerW?: number;
  /** Laundry or dishes still inside (WashData state `clean`; plain `finished` is not it). */
  loadInside: boolean;
  /** When it finished, for the done states (when the state last changed). */
  finishedAt?: number;
  /** When it is expected to finish: now plus the time left, while it runs. */
  readyAt?: number;
  lastCycle?: WashCycle;
  cycleCount?: number;
  energyKwh?: number;
  maintenanceDue: boolean;
  suggestions?: number;
  /** The select's options, as WashData names them (`auto_detect` and the taught programs). */
  programs: string[];
  selectedProgram?: string;
  /** A control's entity id, only when it exists and is not unavailable. */
  controls: WashControls;
};

const PHASE: Record<WashState, WashPhase> = {
  off: 'off',
  idle: 'idle',
  starting: 'running',
  running: 'running',
  ending: 'running',
  paused: 'paused',
  user_paused: 'paused',
  finished: 'done',
  clean: 'done',
  anti_wrinkle: 'done',
  delay_wait: 'waiting',
  interrupted: 'problem',
  force_stopped: 'problem',
  unknown: 'off',
  unavailable: 'off',
};

/** The state name WashData reports; without a state sensor the "running" sensor decides. */
function stateOf(s: States, base: string): WashState {
  const raw = present(s, 'sensor', base, 'state')?.state.trim().toLowerCase();
  const known = STATES.find((x) => x === raw);
  if (known) return known;
  const running = present(s, 'binary_sensor', base, 'running')?.state;
  if (raw === undefined || raw === 'unknown') return running === 'on' ? 'running' : 'unknown';
  return 'unavailable';
}

const usable = (st: HAState | undefined) => !!st && st.state !== 'unavailable';

/** One normalised look at a WashData device. `now` (epoch ms) is only used for the expected finish time. */
export function washView(states: States, base: string, now = Date.now()): WashView {
  const dev = washdataAt(states, base);
  const name = dev?.name ?? nameOf(states, base);
  const kind = dev?.kind ?? kindOf(states, base, name);
  const state = stateOf(states, base);
  const phase = PHASE[state];
  const get = (suffix: string, domain = 'sensor') => present(states, domain, base, suffix);
  const power = get('current_power');
  const powerW =
    power && power.state !== 'unknown' && power.state !== 'unavailable'
      ? (toWatts(power.state, power.attributes.unit_of_measurement) ?? undefined)
      : undefined;
  const progress = numberOf(get('progress'));
  const remaining = numberOf(get('time_remaining'));
  const programText = textOf(get('program'));
  const program =
    programText && !['off', 'idle', 'none'].includes(programText.toLowerCase())
      ? programText
      : undefined;
  const phaseName = textOf(get('current_phase'));
  const elapsed = numberOf(get('elapsed_time'));
  const total = numberOf(get('total_duration'));
  const cycles = numberOf(get('cycle_count'));
  const energy = numberOf(get('energy_total'));
  const cost = get('last_cycle_cost');
  const started = Date.parse(textOf(get('last_cycle_start')) ?? '');
  const minutes = numberOf(get('last_cycle_duration'));
  const kwh = numberOf(get('last_cycle_energy'));
  const price = numberOf(cost);
  const lastCycle: WashCycle = {
    ...(minutes !== undefined ? { minutes } : {}),
    ...(kwh !== undefined ? { kwh } : {}),
    ...(price !== undefined
      ? {
          cost: price,
          ...(cost?.attributes.unit_of_measurement
            ? { currency: cost.attributes.unit_of_measurement }
            : {}),
        }
      : {}),
    ...(Number.isFinite(started) ? { startedAt: started } : {}),
  };
  const suggested = numberOf(get('suggested_settings_available'));
  const select = get('cycle_program', 'select');
  const options = Array.isArray(select?.attributes.options)
    ? (select.attributes.options as unknown[]).filter((o): o is string => typeof o === 'string')
    : [];
  const changed = Date.parse(present(states, 'sensor', base, 'state')?.last_changed ?? '');
  const ctl = (domain: string, suffix: string) =>
    usable(get(suffix, domain)) ? washEntityId(domain, base, suffix) : undefined;
  return {
    base,
    name,
    kind,
    state,
    phase,
    running: state === 'starting' || state === 'running',
    inCycle:
      state === 'starting' || state === 'running' || state === 'ending' || phase === 'paused',
    ...(program ? { program } : {}),
    ...(phaseName ? { phaseName } : {}),
    ...(progress !== undefined ? { progress: Math.max(0, Math.min(100, progress)) } : {}),
    ...(remaining !== undefined ? { remainingMin: Math.max(0, remaining) } : {}),
    ...(elapsed !== undefined ? { elapsedMin: elapsed } : {}),
    ...(total !== undefined ? { totalMin: total } : {}),
    ...(powerW !== undefined ? { powerW } : {}),
    loadInside: state === 'clean',
    ...(phase === 'done' && Number.isFinite(changed) ? { finishedAt: changed } : {}),
    ...((state === 'running' || state === 'starting' || state === 'ending') &&
    remaining !== undefined
      ? { readyAt: now + Math.max(0, remaining) * 60_000 }
      : {}),
    ...(Object.keys(lastCycle).length ? { lastCycle } : {}),
    ...(cycles !== undefined ? { cycleCount: cycles } : {}),
    ...(energy !== undefined ? { energyKwh: energy } : {}),
    maintenanceDue: get('maintenance_due', 'binary_sensor')?.state === 'on',
    ...(suggested !== undefined && suggested > 0 ? { suggestions: suggested } : {}),
    programs: options,
    ...(textOf(select) ? { selectedProgram: textOf(select) } : {}),
    controls: {
      pause: ctl('button', 'pause_cycle'),
      resume: ctl('button', 'resume_cycle'),
      forceEnd: ctl('button', 'force_end_cycle'),
      markUnloaded: ctl('button', 'mark_unloaded'),
      program: ctl('select', 'cycle_program'),
    },
  };
}
