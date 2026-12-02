// Length units of imported files: metres per unit, the DXF `$INSUNITS` codes, and a guess when a file does not say. Pure.
import type { LengthUnit, Measured } from './floor-import.model';

export const UNIT_M: Record<LengthUnit, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  in: 0.0254,
  ft: 0.3048,
  px: 0.0254 / 96,
};

export const UNIT_LABEL: Record<LengthUnit, string> = {
  mm: 'millimetres',
  cm: 'centimetres',
  m: 'metres',
  in: 'inches',
  ft: 'feet',
  px: 'screen pixels (96 per inch)',
};

export const UNIT_CHOICES: LengthUnit[] = ['m', 'cm', 'mm', 'in', 'ft', 'px'];

/** The DXF `$INSUNITS` codes that matter for a floor plan (the spec has more: microns, miles ...). 0 means "unitless". */
const INSUNITS: Record<number, LengthUnit> = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };
export const unitOfInsunits = (code: number): LengthUnit | null => INSUNITS[code] ?? null;

/** The unit an SVG length suffix means (`12mm`), or null when it has none or an unknown one. */
export function unitOfSuffix(s: string): LengthUnit | null {
  const t = s.trim().toLowerCase();
  if (t === 'mm' || t === 'cm' || t === 'in' || t === 'px') return t;
  if (t === 'm') return 'm';
  if (t === 'pt') return null;
  return null;
}

/** The longest side of the measured walls, in the file's own units (0 when there are none). */
export function longestSide(m: Pick<Measured, 'walls'>): number {
  if (!m.walls.length) return 0;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const w of m.walls)
    for (const p of [w.a, w.b])
      [x0, y0, x1, y1] = [
        Math.min(x0, p.x),
        Math.min(y0, p.y),
        Math.max(x1, p.x),
        Math.max(y1, p.y),
      ];
  return Math.max(x1 - x0, y1 - y0);
}

/**
 * A guess for a file that does not state its unit: a flat is 5 to 40 m across, so the unit that makes the longest side land in that range wins
 * (metres first, then centimetres, millimetres). Returns 'm' for an empty drawing.
 */
export function guessUnit(longest: number): LengthUnit {
  if (!(longest > 0)) return 'm';
  const inRange = (u: LengthUnit) => {
    const metres = longest * UNIT_M[u];
    return metres >= 2 && metres <= 120;
  };
  return (['m', 'cm', 'mm', 'ft', 'in'] as const).find(inRange) ?? 'm';
}
