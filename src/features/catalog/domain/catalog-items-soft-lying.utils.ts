// Scatter pillows lying flat (on a bed, a floor or a seat pad): the editor can only turn items about the vertical axis, so they are their own kinds.
// Built with the same builders as the leaning ones, one colourway per style and size (the first listed, which is the most neutral).
import type { Def } from './catalog.utils';
import {
  LIE,
  SQUARES,
  roundPillow,
  squareId,
  squarePillow,
} from './catalog-items-soft-pillows.utils';
import { defs } from './catalog-items-soft-kit.utils';

const lying = (d: Def): Def => ({
  ...d,
  label: `${d.label}, lying`,
  tags: `${d.tags ?? ''} lying flat bed`.trim(),
});

const seen = new Set<string>();
const SQUARE_LYING: [string, Def][] = SQUARES.flatMap(([size, st, c, col, a]) => {
  const key = `${String(size)}${st}`;
  if (seen.has(key)) return [];
  seen.add(key);
  return [[`${squareId(size, st, col)}_lying`, lying(squarePillow(size, st, c, col, a, LIE))]];
});

export const ITEMS_SOFT_LYING: Record<string, Def> = defs([
  ...SQUARE_LYING,
  ['pillow_round_velvet_40_lying', lying(roundPillow(0.4, 'velvet', '#d9a02c', 'mustard', LIE))],
  ['pillow_round_knit_45_lying', lying(roundPillow(0.45, 'knit', '#ece4d2', 'cream', LIE))],
  ['pillow_round_linen_35_lying', lying(roundPillow(0.35, 'plain', '#9fae94', 'sage', LIE))],
]);
