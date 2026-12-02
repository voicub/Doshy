// Fit the Wi-Fi model to signal readings taken by hand. Three numbers are fitted for a band: `offset` (dB), the distance exponent `n` and the wall scale `k`, by ridge
// regression pulled towards the defaults: with two readings the model barely moves, with twenty it follows them. The access point a reading belongs to is the one the model
// predicts strongest at that spot (a phone mostly joins the strongest), found again after each fit. Pure.
import type { Plan } from '@/features/plans/domain/plan.model';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { SurveySample, WifiBand } from './infra.model';
import {
  bestAt,
  freeSpaceLoss1m,
  makeCtx,
  NO_CAL,
  terms,
  type Ap,
  type Cal,
  type Ctx,
} from './wifi-model.utils';

/** Readings needed before the fit is trusted at all. */
export const MIN_SAMPLES = 3;
const SIGMA = 6; // dB: the scatter of indoor signal around any model (shadowing)
const PRIOR_STD = { offset: 8, n: 0.7, k: 0.5 };
const RANGE = { offset: [-20, 20], n: [1.5, 5], k: [0.2, 3] } as const;
const PASSES = 3;

export type Fit = {
  cal: Cal;
  /** Readings used. */
  count: number;
  /** True once there are enough readings for the numbers to differ from the defaults. */
  fitted: boolean;
  /** Root-mean-square error in dB before the fit (the default model) and after. */
  rmsBefore?: number;
  rmsAfter?: number;
};

const clamp = (v: number, [lo, hi]: readonly [number, number] | readonly number[]) =>
  Math.min(hi, Math.max(lo, v));

/** Solve the 3x3 system A x = b by Gaussian elimination with partial pivoting; undefined when it is singular. */
function solve3(a: number[][], b: number[]): number[] | undefined {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-9) return undefined;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = c + 1; r < 3; r++) {
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k];
    }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--)
    x[r] = (m[r][3] - m[r].slice(r + 1, 3).reduce((s, v, i) => s + v * x[r + 1 + i], 0)) / m[r][r];
  return x;
}

const rms = (errs: number[]) =>
  errs.length ? Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length) : 0;

function errors(
  ctx: Ctx,
  aps: readonly Ap[],
  samples: readonly SurveySample[],
  plan: Plan,
  cal: Cal,
): number[] {
  return samples.flatMap((s) => {
    const b = bestAt(ctx, aps, s.x, s.y, s.level ?? levelIdOf(plan, {}), cal);
    return b ? [b.dbm - s.dbm] : [];
  });
}

/** The fit of one band. Readings of other bands are ignored; no access point or too few readings leaves the defaults. */
export function fitBand(
  plan: Plan,
  aps: readonly Ap[],
  band: WifiBand,
  samples: readonly SurveySample[],
): Fit {
  const mine = samples.filter((s) => s.band === band);
  if (!aps.length || !mine.length) return { cal: NO_CAL, count: 0, fitted: false };
  const ctx = makeCtx(plan, band);
  const levelOf = (s: SurveySample) => s.level ?? levelIdOf(plan, {});
  const before = rms(errors(ctx, aps, mine, plan, NO_CAL));
  if (mine.length < MIN_SAMPLES)
    return { cal: NO_CAL, count: mine.length, fitted: false, rmsBefore: before, rmsAfter: before };
  const lam = [0, 1, 2].map((i) => (SIGMA / Object.values(PRIOR_STD)[i]) ** 2);
  const theta0 = [NO_CAL.offset, NO_CAL.n, NO_CAL.k];
  let cal = NO_CAL;
  for (let pass = 0; pass < PASSES; pass++) {
    const A = lam.map((l, i) => [0, 1, 2].map((j) => (i === j ? l : 0)));
    const rhs = lam.map((l, i) => l * theta0[i]);
    for (const s of mine) {
      const b = bestAt(ctx, aps, s.x, s.y, levelOf(s), cal);
      if (!b) continue;
      const ap = aps[b.ap];
      const t = terms(ctx, ap, s.x, s.y, levelOf(s));
      // measured - (tx - PL0 - floors) = offset - 10 n log10 d - k walls
      const y = s.dbm - (ap.tx - freeSpaceLoss1m(band) - t.floors);
      const x = [1, -10 * Math.log10(t.d), -t.walls];
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) A[i][j] += x[i] * x[j];
        rhs[i] += x[i] * y;
      }
    }
    const th = solve3(A, rhs);
    if (!th) break;
    cal = {
      offset: clamp(th[0], RANGE.offset),
      n: clamp(th[1], RANGE.n),
      k: clamp(th[2], RANGE.k),
    };
  }
  return {
    cal,
    count: mine.length,
    fitted: true,
    rmsBefore: before,
    rmsAfter: rms(errors(ctx, aps, mine, plan, cal)),
  };
}
