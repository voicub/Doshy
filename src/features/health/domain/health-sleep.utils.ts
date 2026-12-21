// Sleep from a sensor that reports a stage word over time (asleep, core, deep, rem, awake, in bed): the changes grouped into sessions (a night, or a nap), with the minutes
// per stage. Short wake-ups do not split a night. Pure; a sensor that reports only "last night's minutes" needs none of this (it is a duration metric).
import { dayStart } from './health-summary.utils';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** The part of a history state series read here (`StateSeries` fits). */
export type StateLike = { t: readonly number[]; s: readonly string[] };

export type Stage = 'asleep' | 'core' | 'deep' | 'rem' | 'awake' | 'inBed';

const STAGE_WORDS: Record<string, Stage> = {
  asleep: 'asleep',
  sleeping: 'asleep',
  sleep: 'asleep',
  asleep_unspecified: 'asleep',
  unspecified: 'asleep',
  core: 'core',
  light: 'core',
  asleep_core: 'core',
  deep: 'deep',
  asleep_deep: 'deep',
  rem: 'rem',
  asleep_rem: 'rem',
  awake: 'awake',
  wake: 'awake',
  awake_in_bed: 'awake',
  out_of_bed: 'awake',
  in_bed: 'inBed',
  inbed: 'inBed',
  bed: 'inBed',
};

/** A state text as a sleep stage; null for anything else (home, unknown, unavailable: they end a session). */
export const stageOf = (word: string): Stage | null =>
  STAGE_WORDS[word.trim().toLowerCase()] ?? null;

export type SleepSession = {
  start: number;
  end: number;
  /** A session that starts in the daytime hours and is short. */
  nap: boolean;
  asleepMs: number;
  inBedMs: number;
  awakeMs: number;
  stagesMs: Record<'asleep' | 'core' | 'deep' | 'rem', number>;
};

type Opts = { gapMs?: number; minMs?: number; now?: number; tzMin?: number };

const empty = (start: number): SleepSession => ({
  start,
  end: start,
  nap: false,
  asleepMs: 0,
  inBedMs: 0,
  awakeMs: 0,
  stagesMs: { asleep: 0, core: 0, deep: 0, rem: 0 },
});

function isNap(s: SleepSession, tzMin?: number): boolean {
  const hour = (s.start - dayStart(s.start, tzMin)) / HOUR;
  return hour >= 9 && hour < 18 && s.end - s.start < 4 * HOUR;
}

/**
 * Sessions from state changes, oldest first. A wake-up shorter than `gapMs` (default 90 min) stays inside the night; a longer one, or an unknown state, ends it. A session
 * with less than `minMs` (20 min) asleep is dropped. The last state holds until `now`.
 */
export function sleepSessions(series: StateLike | undefined, opts: Opts = {}): SleepSession[] {
  if (!series || !series.t.length) return [];
  const gapMs = opts.gapMs ?? 90 * MIN;
  const minMs = opts.minMs ?? 20 * MIN;
  const out: SleepSession[] = [];
  let cur: SleepSession | null = null;
  let awakeRun = 0;
  const close = (): void => {
    if (cur && cur.asleepMs >= minMs) {
      cur.end -= awakeRun; // trailing wake time is not part of the night
      cur.awakeMs -= awakeRun;
      cur.nap = isNap(cur, opts.tzMin);
      out.push(cur);
    }
    cur = null;
    awakeRun = 0;
  };
  series.t.forEach((t, i) => {
    const end = i + 1 < series.t.length ? series.t[i + 1] : (opts.now ?? t);
    const len = Math.max(0, end - t);
    const stage = stageOf(series.s[i]);
    if (stage === null) return close();
    if (stage === 'awake') {
      if (cur && len < gapMs && awakeRun + len < gapMs) {
        cur.awakeMs += len;
        cur.end = end;
        awakeRun += len;
        return undefined;
      }
      return close();
    }
    cur ??= empty(t);
    awakeRun = 0;
    cur.end = end;
    if (stage === 'inBed') cur.inBedMs += len;
    else {
      cur.stagesMs[stage] += len;
      cur.asleepMs += len;
    }
    return undefined;
  });
  close();
  return out;
}

/** The night each session belongs to: the local day it ended on. Sessions of one night add up; naps are left out. Oldest first. */
export function nightsOf(
  sessions: readonly SleepSession[],
  tzMin?: number,
): { day: number; asleepMs: number }[] {
  const byDay: Record<number, number> = {};
  for (const s of sessions)
    if (!s.nap) byDay[dayStart(s.end, tzMin)] = (byDay[dayStart(s.end, tzMin)] ?? 0) + s.asleepMs;
  return Object.entries(byDay)
    .map(([day, asleepMs]) => ({ day: Number(day), asleepMs }))
    .sort((a, b) => a.day - b.day);
}
