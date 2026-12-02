// "Why was it cold at 3 am": a handful of transparent rules over the room's history, each producing a cause with a
// score from 0 to 1. No model, no learning: every score is a plain formula below. Pure: no React, no store, no clock.
//
// Causes are ranked by score (highest first), those under 0.15 are dropped, at most 5 are kept, and ties keep the
// fixed rule order: window, heating-off, setback, heating-short, outdoor, no-sun. The lookback defaults to 6 hours.
//   no-data       The room temperature has no value at `at`. Single cause, score 1, nothing else is reported.
//   window        Each exterior window with an open interval overlapping the lookback (clipped to it); one cause per
//                 window, its strongest interval. score = 0.1 + 0.5 * min(1, minutesOpen / 60), plus 0.3 when the room
//                 cooled by at least 0.5 K from the start of the interval to 30 minutes after its end (or to `at`).
//   heating-off   A heating series exists, the room is at least 0.5 K under the setpoint (else under comfort.tempMin)
//                 and the heating was not on at any time in the last 60 minutes. score = min(0.9, 0.4 + 0.1 * deficit K).
//                 The detail names when the current off stretch began (clipped to the lookback).
//   setback       The setpoint at `at` is at least 1.5 K under the setpoint 6 hours earlier, or under comfort.tempMin,
//                 and the room is cold. score = min(0.8, 0.3 + 0.1 * max(drop, shortfall below tempMin) K).
//   heating-short The heating was on for at least 70 % of the last hour, yet the room is at least 0.5 K under its
//                 target, or fell by 0.3 K or more in that hour without being above the target. score =
//                 min(0.8, 0.35 + 0.1 * deficit K) plus 0.1 when it fell.
//   outdoor       Outdoors was 5 C or colder at `at`, or at least 5 K colder than at the start of the lookback, and the
//                 room is cold. score = max(0.15 + 0.5 * clamp((5 - outdoor) / 15), 0.15 + 0.4 * clamp((fall - 5) / 10)).
//   no-sun        Weak by design, only with sunElevation and a cold room: the sun stayed below the horizon for the whole
//                 lookback while the room fell by 0.5 K or more (score 0.2), or it is daytime with the sun under 5
//                 degrees and the room below comfort.tempMin (score 0.16).
// "Cold" means below comfort.tempMin, fallen by 1 K or more over the lookback, or 1 K under the usual temperature.
import {
  fmtClock,
  HOUR,
  MIN,
  onIntervals,
  type Interval,
  type Series,
} from '@/features/live/domain/stats.utils';
import { DAY_MS, valueAt } from '@/features/thermal/domain/series-math.utils';
import { isLeakOpen } from '@/features/thermal/domain/leak.utils';

export type ColdInput = {
  at: number;
  lookbackMs?: number;
  room: { id: string; name: string };
  temp: Series | undefined;
  setpoint?: Series;
  heating?: Series;
  windows: { id: string; label: string; series: Series | undefined; exterior: boolean }[];
  outdoor?: Series;
  sunElevation?: (t: number) => number;
  typical?: Series[];
  comfort: { tempMin: number };
};

export type ColdCauseKind =
  'window' | 'heating-off' | 'setback' | 'heating-short' | 'outdoor' | 'no-sun' | 'no-data';
export type ColdCause = {
  kind: ColdCauseKind;
  score: number;
  title: string;
  detail: string;
  from?: number;
  to?: number;
};
export type ColdReport = {
  at: number;
  temp?: number;
  start?: number;
  drop?: number;
  belowComfort: boolean;
  usual?: number;
  causes: ColdCause[];
  summary: string;
};

const MIN_SCORE = 0.15;
const MAX_CAUSES = 5;
const DEFAULT_LOOKBACK = 6 * HOUR;
const SETPOINT_HOLD = 7 * DAY_MS;
const HEAT: Record<string, true> = { heating: true, heat: true, on: true };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** One decimal, never "-0.0". */
const f1 = (n: number) => (Math.round(n * 10) / 10 + 0).toFixed(1);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

type Ctx = {
  input: ColdInput;
  at: number;
  from: number;
  temp: number;
  drop: number | undefined;
  cold: boolean;
  /** What the room should be at: the setpoint, else the comfort minimum. */
  target: number;
};

const heatOn = (s: string) => HEAT[s.toLowerCase()] === true || Number(s) > 0;

/** Intervals the heating series was on within [from, to]. */
function heatIntervals(s: Series, from: number, to: number): Interval[] {
  const changes = s.kind === 'state' ? s.changes : s.t.map((t, i) => ({ t, s: String(s.v[i]) }));
  return onIntervals(changes, from, to, heatOn);
}

function windowCauses(c: Ctx): ColdCause[] {
  const out: ColdCause[] = [];
  for (const w of c.input.windows) {
    if (!w.exterior || w.series?.kind !== 'state') continue;
    let best: ColdCause | undefined;
    for (const iv of onIntervals(w.series.changes, c.from, c.at, isLeakOpen)) {
      const mins = (iv.end - iv.start) / MIN;
      const before = valueAt(c.input.temp, iv.start);
      const after = valueAt(c.input.temp, Math.min(iv.end + 30 * MIN, c.at));
      const cooled = before !== undefined && after !== undefined ? before - after : 0;
      const score = 0.1 + 0.5 * clamp01(mins / 60) + (cooled >= 0.5 ? 0.3 : 0);
      if (best && best.score >= score) continue;
      const confirm =
        cooled >= 0.5 ? `; the room cooled by ${f1(cooled)} K, which confirms it` : '';
      best = {
        kind: 'window',
        score,
        title: `${w.label} open ${fmtClock(iv.start)} to ${fmtClock(iv.end)}`,
        detail: `${w.label} was open for ${Math.round(mins)} minutes${confirm}.`,
        from: iv.start,
        to: iv.end,
      };
    }
    if (best) out.push(best);
  }
  return out;
}

function heatingCauses(c: Ctx): ColdCause[] {
  const { heating } = c.input;
  if (!heating) return [];
  const deficit = c.target - c.temp;
  const lastHour = heatIntervals(heating, c.at - HOUR, c.at);
  const onMs = lastHour.reduce((s, i) => s + i.end - i.start, 0);
  if (!lastHour.length && deficit >= 0.5) {
    const ons = heatIntervals(heating, c.from, c.at);
    const since = ons.length ? ons[ons.length - 1].end : c.from;
    return [
      {
        kind: 'heating-off',
        score: Math.min(0.9, 0.4 + 0.1 * deficit),
        title: 'Heating was off',
        detail: `Heating was off since ${fmtClock(since)}; the room was ${f1(deficit)} K under ${f1(c.target)} C.`,
        from: since,
        to: c.at,
      },
    ];
  }
  const t60 = valueAt(c.input.temp, c.at - HOUR);
  const fell = t60 !== undefined ? t60 - c.temp : 0;
  const struggling = deficit >= 0.5 || (fell >= 0.3 && deficit >= 0);
  if (onMs < 0.7 * HOUR || !struggling) return [];
  const out = valueAt(c.input.outdoor, c.at);
  const outside = out !== undefined ? ` (outdoor ${f1(out)} C)` : '';
  return [
    {
      kind: 'heating-short',
      score: Math.min(0.8, 0.35 + 0.1 * Math.max(0, deficit)) + (fell >= 0.3 ? 0.1 : 0),
      title: 'Heating was running but could not keep up',
      detail: `Heating was on ${Math.round((onMs / HOUR) * 100)} % of the last hour${outside}.`,
      from: c.at - HOUR,
      to: c.at,
    },
  ];
}

function setbackCause(c: Ctx): ColdCause[] {
  const now = valueAt(c.input.setpoint, c.at, SETPOINT_HOLD);
  if (now === undefined || !c.cold) return [];
  const earlier = valueAt(c.input.setpoint, c.at - 6 * HOUR, SETPOINT_HOLD);
  const lowered = earlier !== undefined ? earlier - now : 0;
  const shortfall = c.input.comfort.tempMin - now;
  if (lowered < 1.5 && shortfall <= 0) return [];
  const hour = new Date(c.at).getHours();
  const night = hour < 7 || hour >= 22 ? ' at night' : '';
  return [
    {
      kind: 'setback',
      score: Math.min(0.8, 0.3 + 0.1 * Math.max(lowered, shortfall)),
      title: `Heating was set to ${Number(f1(now))} C${night}`,
      detail: `The target was ${Number(f1(now))} C, under the comfort minimum of ${Number(f1(c.input.comfort.tempMin))} C.`,
    },
  ];
}

function outdoorCause(c: Ctx): ColdCause[] {
  const o = valueAt(c.input.outdoor, c.at);
  if (o === undefined || !c.cold) return [];
  const o0 = valueAt(c.input.outdoor, c.from);
  const fall = o0 !== undefined ? o0 - o : 0;
  if (o > 5 && fall < 5) return [];
  const score = Math.max(0.15 + 0.5 * clamp01((5 - o) / 15), 0.15 + 0.4 * clamp01((fall - 5) / 10));
  const detail =
    fall >= 5 ? `Outdoors it fell by ${f1(fall)} K to ${f1(o)} C.` : `It was ${f1(o)} C outside.`;
  return [{ kind: 'outdoor', score, title: `Cold outside: ${f1(o)} C`, detail }];
}

function sunCause(c: Ctx): ColdCause[] {
  const sun = c.input.sunElevation;
  if (!sun || !c.cold) return [];
  const el = sun(c.at);
  let allDown = true;
  for (let t = c.from; t <= c.at; t += 30 * MIN) allDown = allDown && sun(t) <= 0;
  if (allDown && el <= 0 && (c.drop ?? 0) >= 0.5) {
    return [
      {
        kind: 'no-sun',
        score: 0.2,
        title: 'No sun',
        detail: 'The sun was below the horizon the whole time, so no solar heat reached the room.',
      },
    ];
  }
  if (el > 0 && el < 5 && c.temp < c.input.comfort.tempMin) {
    return [
      {
        kind: 'no-sun',
        score: 0.16,
        title: 'Very little sun',
        detail: `The sun was only ${Math.round(el)} degrees above the horizon.`,
      },
    ];
  }
  return [];
}

/** Mean of each typical series read at the same clock time, series i being the day i + 1 days before. */
function usualAt(typical: Series[] | undefined, at: number): number | undefined {
  const vals = (typical ?? []).flatMap((s, i) => valueAt(s, at - (i + 1) * DAY_MS) ?? []);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : undefined;
}

const hoursLabel = (ms: number) => {
  const h = Number((ms / HOUR).toFixed(1));
  return h === 1 ? '1 hour' : `${h} hours`;
};

function summarise(r: Omit<ColdReport, 'summary'>, name: string, lookback: number): string {
  const head = `At ${fmtClock(r.at)} the ${name.toLowerCase()}`;
  if (r.temp === undefined) return `${head} sensor had no reading then.`;
  const usual = r.usual !== undefined ? `, usually ${f1(r.usual)} C at this time` : '';
  const move =
    r.drop !== undefined && Math.abs(r.drop) >= 0.5
      ? ` (${f1(Math.abs(r.drop))} K ${r.drop > 0 ? 'colder' : 'warmer'} than ${hoursLabel(lookback)} before)`
      : '';
  const why = r.causes.length
    ? ` Most likely: ${lowerFirst(r.causes[0].title)}.`
    : ' Nothing unusual stands out.';
  return `${head} was ${f1(r.temp)} C${usual}${move}.${why}`;
}

/** The ranked likely causes of a cold room at one moment. See the header for every rule. */
export function explainCold(input: ColdInput): ColdReport {
  const lookback = input.lookbackMs ?? DEFAULT_LOOKBACK;
  const from = input.at - lookback;
  const temp = valueAt(input.temp, input.at);
  if (temp === undefined) {
    const causes: ColdCause[] = [
      {
        kind: 'no-data',
        score: 1,
        title: 'The room sensor had no reading then',
        detail: 'Without a temperature there is nothing to explain.',
      },
    ];
    const base = { at: input.at, belowComfort: false, causes };
    return { ...base, summary: summarise(base, input.room.name, lookback) };
  }
  const start = valueAt(input.temp, from);
  const drop = start !== undefined ? start - temp : undefined;
  const usual = usualAt(input.typical, input.at);
  const belowComfort = temp < input.comfort.tempMin;
  const cold = belowComfort || (drop ?? 0) >= 1 || (usual !== undefined && temp <= usual - 1);
  const sp = valueAt(input.setpoint, input.at, SETPOINT_HOLD);
  const ctx: Ctx = {
    input,
    at: input.at,
    from,
    temp,
    drop,
    cold,
    target: sp ?? input.comfort.tempMin,
  };
  const causes = [
    ...windowCauses(ctx),
    ...heatingCauses(ctx),
    ...setbackCause(ctx),
    ...outdoorCause(ctx),
    ...sunCause(ctx),
  ]
    .filter((x) => x.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_CAUSES);
  const base = { at: input.at, temp, start, drop, belowComfort, usual, causes };
  return { ...base, summary: summarise(base, input.room.name, lookback) };
}
