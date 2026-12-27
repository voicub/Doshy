import { IMPORT_PRESETS } from './model-budget.utils';
import type { ImportDetail } from './model-finder.model';

/**
 * What "Fit to budget" and "Optimise my home" leave on a model piece: the preset its file was re-optimised at and the id of the ORIGINAL model file it came from.
 * The original is kept (never deleted by the tool), so Restore original works, and a later re-optimise always starts again from it: quality never compounds.
 */
export type PieceOptimise = { preset: ImportDetail; from: string };

/** The presets from the lightest touch to the lightest result: the order a re-optimise steps down. */
export const PRESET_ORDER: readonly ImportDetail[] = ['high', 'standard', 'light', 'tiny'];

export const PRESET_LABEL: Record<ImportDetail, string> = {
  tiny: 'Tiny',
  light: 'Light',
  standard: 'Standard',
  high: 'High',
};

export const isPreset = (v: unknown): v is ImportDetail =>
  typeof v === 'string' && Object.hasOwn(IMPORT_PRESETS, v);

/** "Optimised for speed (Light)": the badge of an optimised piece. */
export const optimisedText = (o: PieceOptimise): string =>
  `Optimised for speed (${PRESET_LABEL[o.preset]})`;
