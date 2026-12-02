// One-zone overheating model: how many hours a room's air stays above the limit on a given day, and what closing the blinds would change. Pure: no React, no clock.
//
// Model and where it is rough:
//  * a single air and mass node per room: C * dT/dt = H * (Tout - T) + Qsolar + Qinternal, with C = MASS_J_PER_M2K[mass] * floor area and H = lossPerM2 * floor area (W/K);
//  * no heat flow between rooms, no ventilation by the occupants (windows opened, fans), constant internal gains, no sky or ground reflection, windows only (roof and wall solar gain ignored);
//  * Qsolar is the room's hourly solar power taken at the middle of its hour and interpolated linearly; Tout is taken at the start of its hour and interpolated linearly; days repeat;
//  * step 10 minutes with the exact exponential solution for constant inputs, so any step is stable;
//  * two identical days are run and the second is reported (the first is the warm-up); the start is the periodic mean (mean Tout + mean heat gain / H), which a lone mean Tout is not,
//    because a heavy room takes more than a day to forget its start;
//  * hours above the limit count 10 minute steps whose end temperature is above it.
import { MASS_J_PER_M2K, type ResolvedThermal } from '@/features/thermal/domain/thermal.model';
import type { OutdoorDay } from './outdoor-day.utils';
import type { RoomGain } from './solar-gain.utils';

export type BlindsAdvice = {
  fromHour: number;
  toHour: number;
  hoursAboveWith: number;
  /** kWh */
  saves: number;
};
export type RoomHeat = {
  roomId: string;
  roomName: string;
  /** 24 indoor degrees C at the start of each clock hour */
  hourly: number[];
  peak: number;
  peakHour: number;
  /** hours above limit, 10 minute resolution */
  hoursAbove: number;
  gainKwh: number;
  risk: 'low' | 'medium' | 'high';
  blinds?: BlindsAdvice;
};

type Overheat = ResolvedThermal['overheat'];

const STEP_S = 600;
const STEP_H = STEP_S / 3600;
const STEPS_PER_HOUR = 6;
const BLINDS_FACTOR = 0.25;
const BLINDS_SHARE = 0.5;

/** Linear value at hour-of-day `x` (fractional, may be negative or past 24) of a 24 value daily cycle whose samples sit at `offset` hours into their hour. */
function cycleAt(values: readonly number[], x: number, offset: number): number {
  const p = (((x - offset) % 24) + 24) % 24;
  const i = Math.floor(p);
  const f = p - i;
  return values[i] * (1 - f) + values[(i + 1) % 24] * f;
}

const mean = (xs: readonly number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;

type Zone = { hourly: number[]; peak: number; peakHour: number; hoursAbove: number };

/** Run the room over two days and report the second. `solar` is 24 hourly W. */
function runZone(
  floorArea: number,
  solar: readonly number[],
  outdoor: OutdoorDay,
  s: Overheat,
): Zone {
  const c = MASS_J_PER_M2K[s.mass] * floorArea;
  const h = s.lossPerM2 * floorArea;
  const internal = s.internalGain * floorArea;
  const decay = Math.exp((-STEP_S * h) / c);
  let t = mean(outdoor.temp) + (mean(solar) + internal) / h;
  const hourly: number[] = [];
  let peak = -Infinity;
  let peakHour = 0;
  let above = 0;
  for (let step = 0; step < 2 * 24 * STEPS_PER_HOUR; step++) {
    const day2 = step >= 24 * STEPS_PER_HOUR;
    const clockH = (step % (24 * STEPS_PER_HOUR)) / STEPS_PER_HOUR;
    if (day2 && step % STEPS_PER_HOUR === 0) hourly.push(t);
    const mid = clockH + STEP_H / 2;
    const eq = cycleAt(outdoor.temp, mid, 0) + (cycleAt(solar, mid, 0.5) + internal) / h;
    t = eq + (t - eq) * decay;
    if (!day2) continue;
    if (t > s.limit) above++;
    if (t > peak) {
      peak = t;
      peakHour = Math.floor(clockH);
    }
  }
  return { hourly, peak, peakHour, hoursAbove: above / STEPS_PER_HOUR };
}

/** high when hoursAbove >= 4 or peak >= limit + 3, medium when hoursAbove >= 1 or peak >= limit, else low. */
function riskOf(hoursAbove: number, peak: number, limit: number): RoomHeat['risk'] {
  if (hoursAbove >= 4 || peak >= limit + 3) return 'high';
  return hoursAbove >= 1 || peak >= limit ? 'medium' : 'low';
}

/** The contiguous hours around the solar peak where the power is at least half the peak, started one hour earlier (the room needs a head start). [from, to) in clock hours. */
function blindsWindow(g: RoomGain): { from: number; to: number } {
  const keep = g.peak * BLINDS_SHARE;
  let lo = g.peakHour;
  let hi = g.peakHour;
  while (lo > 0 && g.hourly[lo - 1] >= keep) lo--;
  while (hi < 23 && g.hourly[hi + 1] >= keep) hi++;
  return { from: Math.max(0, lo - 1), to: hi + 1 };
}

function blindsFor(g: RoomGain, o: OutdoorDay, s: Overheat): BlindsAdvice | undefined {
  if (!(g.peak > 0)) return undefined;
  const { from, to } = blindsWindow(g);
  const reduced = g.hourly.map((w, hr) => (hr >= from && hr < to ? w * BLINDS_FACTOR : w));
  const withBlinds = runZone(g.floorArea, reduced, o, s);
  const saved = g.hourly.reduce((acc, w, hr) => acc + w - reduced[hr], 0);
  return { fromHour: from, toHour: to, hoursAboveWith: withBlinds.hoursAbove, saves: saved / 1000 };
}

/** Indoor temperature of each room for the day, hours above the limit, a risk class and (when it is ever too warm) a blinds suggestion. */
export function overheatDay(args: {
  gains: RoomGain[];
  outdoor: OutdoorDay;
  settings: Overheat;
}): RoomHeat[] {
  const { gains, outdoor, settings } = args;
  return gains.map((g) => {
    const run = runZone(g.floorArea, g.hourly, outdoor, settings);
    const heat: RoomHeat = {
      roomId: g.roomId,
      roomName: g.roomName,
      hourly: run.hourly,
      peak: run.peak,
      peakHour: run.peakHour,
      hoursAbove: run.hoursAbove,
      gainKwh: g.kwh,
      risk: riskOf(run.hoursAbove, run.peak, settings.limit),
    };
    const blinds = run.hoursAbove > 0 ? blindsFor(g, outdoor, settings) : undefined;
    return blinds ? { ...heat, blinds } : heat;
  });
}

/** By hours above the limit (most first), then peak (highest first). */
export function rankRooms(rooms: readonly RoomHeat[]): RoomHeat[] {
  return [...rooms].sort((a, b) => b.hoursAbove - a.hoursAbove || b.peak - a.peak);
}

const hourText = (h: number) => `${String(h).padStart(2, '0')}:00`;
const hoursWord = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`;

/** Plain sentence: 'Living room: about 5 hours above 26 C, peaking at 29.4 C around 17:00 (estimated). Close the blinds 11:00 to 17:00 to cut it to 1 hour.' */
export function overheatSentence(r: RoomHeat, limit: number): string {
  const peak = `${r.peak.toFixed(1)} C`;
  if (r.hoursAbove <= 0)
    return `${r.roomName}: stays at or below ${limit} C, peaking at ${peak} around ${hourText(r.peakHour)} (estimated).`;
  const head = `${r.roomName}: about ${hoursWord(Math.max(1, Math.round(r.hoursAbove)))} above ${limit} C, peaking at ${peak} around ${hourText(r.peakHour)} (estimated).`;
  if (!r.blinds) return head;
  const { fromHour, toHour, hoursAboveWith } = r.blinds;
  const left = Math.round(hoursAboveWith);
  const result = left < 1 ? `to keep it below ${limit} C` : `to cut it to ${hoursWord(left)}`;
  return `${head} Close the blinds ${hourText(fromHour)} to ${hourText(toHour)} ${result}.`;
}
