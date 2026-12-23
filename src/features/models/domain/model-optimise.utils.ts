import { Vector3 } from 'three';
import {
  exportGlb,
  optimiseModel,
  type OptimiseResult,
} from '@/features/cars/domain/car-optimise.utils';
import { glbStats } from './glb-stats.utils';
import { disposeTemplate, parseModel } from './model-load.utils';
import { importTargets } from './model-budget.utils';
import type { ImportDetail, ModelStats } from './model-finder.model';

/**
 * Makes a downloaded model cheap for the isometric view, in the browser: merges its meshes per material, simplifies near and far
 * levels of detail to the import preset, shrinks the pictures and stores opaque ones as JPEG. Needs canvas and FileReader.
 */
export type OptimisedModel = { glb: ArrayBuffer; before: ModelStats; after: ModelStats };

const NOT_A_MODEL = 'That does not look like a 3D model file.';
const NOTHING = 'This model has nothing to draw.';
// where each stage sits on the progress bar
const PARSE_END = 0.1;
const OPTIMISE_END = 0.85;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** A re-encode must never make a model worse: bigger file and no gain in triangles or draw calls means the input stays. */
const worse = (after: ModelStats, before: ModelStats) =>
  after.fileBytes > before.fileBytes &&
  after.triangles >= before.triangles &&
  after.drawCalls >= before.drawCalls;

export async function optimiseModelFile(
  buf: ArrayBuffer,
  detail: ImportDetail,
  onStep?: (fraction: number, label: string) => void,
): Promise<OptimisedModel> {
  const before = glbStats(buf);
  if (!before) throw new Error(NOT_A_MODEL);
  if (before.triangles === 0) throw new Error(NOTHING);

  onStep?.(0, 'Reading the model');
  const source = await parseModel(buf, 'glb');
  let result: OptimiseResult | null = null;
  try {
    onStep?.(PARSE_END, 'Reading the model');
    result = await optimiseModel(
      source.root,
      { ...importTargets(before.triangles, detail), jpeg: true },
      (f, label) => onStep?.(PARSE_END + f * (OPTIMISE_END - PARSE_END), label),
    );
    onStep?.(OPTIMISE_END, 'Packing the file');
    await tick();
    const glb = await exportGlb(result.root);
    await tick();
    const after = glbStats(glb);
    if (!after) throw new Error('The optimised model could not be packed into a file.');
    onStep?.(1, 'Done');
    return worse(after, before) ? { glb: buf, before, after: before } : { glb, before, after };
  } finally {
    disposeTemplate(source);
    if (result) disposeTemplate({ root: result.root, size: new Vector3() });
  }
}
