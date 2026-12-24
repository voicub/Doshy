import { MAX_TINT_KEY } from './model-tint.utils';

/** A lamp has a few glowing materials at most (a shade, a bulb, an LED); the rest of a model's materials are its body. */
export const MAX_GLOW_MATERIALS = 16;
const CONTROL = /[\u0000-\u001f\u007f]/;

/**
 * The glowing materials of a model light (`CustomPiece.glow`), made valid: the keys of `materialKeys` (src/features/models/domain/model-tint-apply.utils.ts: the same keys the
 * colour list uses), text only, no empty, over long or control-character key, no `__proto__`, each once, at most 16. undefined when nothing is left.
 * A key the model does not have is kept and simply glows nothing (a re-imported file with other material names).
 */
export function cleanGlowKeys(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const keys = raw.filter(
    (k): k is string =>
      typeof k === 'string' &&
      k.length > 0 &&
      k.length <= MAX_TINT_KEY &&
      k !== '__proto__' &&
      !CONTROL.test(k),
  );
  const unique = [...new Set(keys)].slice(0, MAX_GLOW_MATERIALS);
  return unique.length ? unique : undefined;
}

/** Names of materials that usually glow in a lamp model: the shade, the bulb, the diffuser, the LED. */
const GLOW_NAME =
  /shade|bulb|glass|diffus|lamp|light|led|glow|emissi|globe|lens|neon|tube|candle|flame|filament/i;

/**
 * Which materials a model that has just been made a light starts with as glowing: the ones the file already marks as emissive and those whose name says shade, bulb,
 * glass, diffuser, LED and the like. The owner ticks the right ones afterwards; nothing glows when nothing fits.
 */
export function defaultGlowKeys(rows: readonly { key: string; emissive: boolean }[]): string[] {
  return (
    cleanGlowKeys(rows.filter((r) => r.emissive || GLOW_NAME.test(r.key)).map((r) => r.key)) ?? []
  );
}
