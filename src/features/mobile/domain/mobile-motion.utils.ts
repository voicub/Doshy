// Mobile dashboard motion: how much may move, and the maths of a count-up. Pure (no React, no DOM): src/features/mobile/presentation/motion.context.tsx feeds it the tier and the
// reduced-motion flag. Levels are documented in docs/mobile.md ("Motion").
import type { Tier } from '@/core/lib/quality.store';

/** off: nothing moves (the final picture is drawn at once). calm: one-shot motion only (entrances, state changes, count-ups, presses). full: also gentle endless loops (float, pulse, flow). */
export type MotionLevel = 'off' | 'calm' | 'full';
export const MOTION_LEVELS: readonly MotionLevel[] = ['off', 'calm', 'full'];
/** The dashboard's own ceiling, as the owner picked it in the configurator. */
export type MotionCeiling = MotionLevel;

export const isMotionLevel = (v: unknown): v is MotionLevel =>
  v === 'off' || v === 'calm' || v === 'full';

const rank = (l: MotionLevel): number => MOTION_LEVELS.indexOf(l);
const lowest = (a: MotionLevel, b: MotionLevel): MotionLevel => (rank(a) <= rank(b) ? a : b);

/** What a graphics tier allows on its own. Eco and Light: nothing (a Raspberry Pi); Balanced: one-shot motion only; Detailed and Ultra: everything. */
export const TIER_MOTION: Record<Tier, MotionLevel> = {
  eco: 'off',
  low: 'off',
  medium: 'calm',
  high: 'full',
  ultra: 'full',
};

/** The level in force: the lowest of the dashboard's ceiling, the tier's own and "off" when the person asked their system for reduced motion. */
export function motionLevel(
  ceiling: MotionCeiling,
  tier: Tier,
  reducedMotion: boolean,
): MotionLevel {
  if (reducedMotion) return 'off';
  return lowest(isMotionLevel(ceiling) ? ceiling : 'full', TIER_MOTION[tier]);
}

/** Cards that get their own entrance delay (the next ones share the last); more would only make the page feel slow to arrive. */
export const STAGGER_CAP = 12;
/** The entrance delay of the n-th child (0-based) in ms. */
export const staggerMs = (index: number, stepMs = 45): number =>
  Math.min(Math.max(0, Math.floor(index)), STAGGER_CAP - 1) * stepMs;

export const easeOutCubic = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** How long a count-up runs: longer for a bigger jump, never under 300 ms or over 900 ms. */
export const tweenMs = (from: number, to: number): number => {
  const span = Math.abs(to - from);
  const scale = Math.max(Math.abs(from), Math.abs(to), 1);
  return Math.round(300 + 600 * Math.min(1, span / scale));
};

/** The value `elapsed` ms into a count-up from `from` to `to` lasting `ms`. */
export const tweenAt = (from: number, to: number, elapsed: number, ms: number): number =>
  ms <= 0 ? to : from + (to - from) * easeOutCubic(elapsed / ms);

/** A tweened number as text with the decimals of the target (a count-up to 21.5 shows 20.9, 21.2, 21.5, not 20.8764). */
export const tweenText = (value: number, decimals: number): string =>
  value.toFixed(Math.max(0, Math.min(6, decimals)));

/** Decimals in a number as written ("21.5" -> 1, "100" -> 0, "1e-7" -> 7). */
export function decimalsOf(n: number): number {
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const s = String(n);
  const e = /e-(\d+)$/.exec(s);
  if (e) return Number(e[1]) + (s.split('e')[0].split('.')[1]?.length ?? 0);
  return s.split('.')[1]?.length ?? 0;
}
