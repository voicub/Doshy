// The exploded view: pure rules of its state (no React, no store). The store: src/core/lib/exploded.store.ts; the offsets and the animation: src/features/scene3d/domain/exploded.utils.ts.

/** Levels: the storeys lift apart (and the roof off the top one). Layers: floor, furniture, walls and roof or ceiling separate, level by level. */
export type ExplodedMode = 'levels' | 'layers';
export const EXPLODED_MODES: readonly ExplodedMode[] = ['levels', 'layers'];

/** The explosion the button brings back to when no amount was chosen before (0..1). */
export const DEFAULT_AMOUNT = 0.6;

/** What the owner chose last, the only part of the view that is remembered on this device (the house itself always starts assembled). */
export type ExplodedPrefs = { mode: ExplodedMode; last: number };
export const EXPLODED_DEFAULTS: ExplodedPrefs = { mode: 'levels', last: DEFAULT_AMOUNT };

/** An amount from the slider, a URL or storage: a number from 0 to 1 (anything else is 0). */
export function clampAmount(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

/** Stored preferences read back: unknown shapes fall to the defaults, the remembered amount is never 0 (the button must have something to open to). */
export function cleanExploded(raw: unknown): ExplodedPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const last = clampAmount(r.last);
  return {
    mode: r.mode === 'layers' ? 'layers' : 'levels',
    last: last > 0 ? last : DEFAULT_AMOUNT,
  };
}

/** A plan with one storey has nothing to lift apart in Levels: it shows Layers. */
export const effectiveMode = (mode: ExplodedMode, levelCount: number): ExplodedMode =>
  levelCount < 2 ? 'layers' : mode;

/** `?exploded=` of an embed or a card: "1" and "true" mean the remembered amount, a number from 0 to 1 is that amount, anything else (absent, "0", "off") is assembled. */
export function parseExplodedParam(v: string | null | undefined, last = DEFAULT_AMOUNT): number {
  if (v === null || v === undefined || v === '' || v === 'off' || v === 'false') return 0;
  if (v === 'true' || v === '1') return last;
  return clampAmount(v);
}
