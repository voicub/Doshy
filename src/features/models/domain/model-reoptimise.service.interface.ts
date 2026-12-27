import type { ModelStats } from './model-finder.model';
import type { FitProposal } from './model-fit.utils';

/**
 * Re-optimising the model of a piece in My pieces at a lower preset, and the way back. The original file is always kept (`CustomPiece.optimise.from`), a re-optimise
 * always starts from it so quality never compounds, and a failure leaves the piece and every file exactly as they were.
 */
export interface IModelReoptimise {
  /**
   * Optimises the piece's ORIGINAL model at the proposal's preset, stores the result as a new model file and points the piece at it (`model`, `optimise { preset, from }`;
   * size, tint, skin, light and curtain settings stay, so every placed copy keeps working). Reports `(fraction 0..1, label)`. Returns what the original cost and what
   * the new file costs. Throws a readable Error (the piece is then untouched): the piece is gone, the original is not on this device, the model cannot be read, the result
   * is too big to keep.
   */
  apply(
    proposal: Pick<FitProposal, 'kind' | 'preset'>,
    onStep?: (fraction: number, label: string) => void,
  ): Promise<{ before: ModelStats; after: ModelStats }>;
  /** Points the piece back at its original file and drops `optimise`; the optimised file goes unless another piece uses it. Does nothing for a piece that was not optimised. Throws a readable Error when the original is not on this device. */
  restore(kind: string): Promise<void>;
}
