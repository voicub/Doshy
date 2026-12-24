import type { ClothGather } from './cloth.model';

/**
 * Where a model curtain's cloth sits when it is open or drawn: pure maths shared by the solver (`cloth-sim.utils.ts`, the pins and rest lengths), the vertex binding
 * (`cloth-bind.utils.ts`, the folds) and the tests. `open` is 0 drawn (as imported) .. 1 gathered, like `curtainOpenness` in src/features/appliances/domain/curtain.utils.ts.
 */
export type ClothSide = Exclude<ClothGather, 'auto'>;

/** A fully gathered curtain keeps this share less of its width (it bunches to about a fifth). */
export const BUNCH = 0.78;
/** Metres of cloth per fold, and the deepest a fold may stand out of the plane. */
export const PLEAT_PERIOD = 0.25;
export const PLEAT_MAX = 0.12;
/** The folds stand out toward the room only: a fold never pushes into the wall behind. */
export const PLEAT_BIAS = 0.4;

export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** The width of the cloth as a share of its drawn width. */
export const spanAt = (open: number): number => 1 - BUNCH * clamp01(open);

/** Where the column at `u` (0 left .. 1 right of the drawn cloth) sits at `open`, as a share of the drawn width. For "both" each half gathers toward its own outer edge. */
export function gatherX(u: number, open: number, side: ClothSide): number {
  const c = spanAt(open);
  if (side === 'left') return u * c;
  if (side === 'right') return 1 - (1 - u) * c;
  if (side === 'centre') return 0.5 + (u - 0.5) * c;
  return u <= 0.5 ? u * c : 1 - (1 - u) * c;
}

/** How many folds a cloth of this width has, and how far each one stands out at `open`: the cloth keeps its length while its width shrinks to `spanAt`, so a fold of width P * c needs depth about P * sqrt(1 - c^2) / 4. */
export function pleatsOf(width: number, open: number): { folds: number; depth: number } {
  const folds = Math.max(1, Math.round(width / PLEAT_PERIOD));
  const c = spanAt(open);
  const period = width / folds;
  return { folds, depth: Math.min(PLEAT_MAX, (period * Math.sqrt(Math.max(0, 1 - c * c))) / 4) };
}

/**
 * Which way a mesh gathers when the owner left it on "automatic", from where its vertices sit across the width (`u` 0..1): a gap in the middle with cloth either side is a
 * pair of panels (both); otherwise the cloth bunches toward the edge its weight is nearest to, and a centred sheet goes left (like the net of the catalog curtains).
 */
export function detectGather(us: ArrayLike<number>): ClothSide {
  const n = us.length;
  if (n === 0) return 'left';
  const BINS = 20;
  const hist = new Array<number>(BINS).fill(0);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const u = clamp01(us[i]);
    hist[Math.min(BINS - 1, Math.floor(u * BINS))]++;
    sum += u;
  }
  const side = (from: number, to: number) => hist.slice(from, to).reduce((a, b) => a + b, 0);
  const middle = side(9, 11);
  if (middle <= n * 0.002 && side(0, 9) >= n * 0.15 && side(11, BINS) >= n * 0.15) return 'both';
  const mean = sum / n;
  return mean > 0.6 ? 'right' : 'left';
}

/** The side a gather setting means for a mesh: a named side is used as is, "auto" is read from the mesh. */
export const sideOf = (gather: ClothGather, us: ArrayLike<number>): ClothSide =>
  gather === 'auto' ? detectGather(us) : gather;
