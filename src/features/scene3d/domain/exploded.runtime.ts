import type { ExplodedMode } from '@/core/lib/exploded.utils';

/**
 * The exploded view as the picture has it this frame: `k` is the eased amount (0 = assembled, 1 = fully apart), `mode` the mode the lifts are drawn in (it follows the store's mode
 * only once `k` is back at 0, so switching modes folds the house, changes layout and unfolds it). Written by ExplodedDriver (src/features/scene3d/presentation/exploded-driver.tsx),
 * read by the groups that lift (levels, layers) from their frame callbacks: no React render per frame.
 */
export const explodedLive: { k: number; mode: ExplodedMode } = { k: 0, mode: 'levels' };
