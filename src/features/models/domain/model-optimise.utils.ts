import { Mesh, Texture, type Material, type Object3D } from 'three';
import {
  countTriangles,
  exportGlb,
  optimiseModel,
  type OptimiseResult,
} from '@/features/cars/domain/car-optimise.utils';
import { glbStats } from './glb-stats.utils';
import { stripInterior } from './model-interior-scene.utils';
import { quantiseRoot } from './model-quantise.utils';
import { compressionOfGlb, needsDecoder } from './model-compression.utils';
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

/** From this many triangles the page pauses for seconds while the model is read and simplified (measured: 4.5 million triangles, 12 s), so the bar says so first. */
const LARGE_TRIANGLES = 1_000_000;
const LARGE_LABEL = 'Reading a very large model: the page may pause for a few seconds';

/** Lets the browser draw the bar before a step that will hold the page: after the next frame, not just after a timer (React draws on its own task, which a timer can beat). */
const painted = () =>
  new Promise<void>((r) =>
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => setTimeout(r, 0))
      : setTimeout(r, 0),
  );

/** A re-encode must never make a model worse: bigger file and no gain in triangles or draw calls means the input stays. */
const worse = (after: ModelStats, before: ModelStats) =>
  after.fileBytes > before.fileBytes &&
  after.triangles >= before.triangles &&
  after.drawCalls >= before.drawCalls;

/**
 * Frees what the optimiser made (geometries, material copies, resized pictures). Pictures shared with the source scene stay open: the
 * source may still be in use (the Split parts tool optimises several subsets of one model).
 */
function freeResult(out: Object3D, source: Object3D) {
  const inUse = new Set<unknown>();
  const each = (o: Object3D, fn: (m: Material, t: Texture[]) => void) =>
    o.traverse((c) => {
      if (!(c instanceof Mesh)) return;
      for (const m of Array.isArray(c.material) ? c.material : [c.material]) {
        const fields: unknown[] = Object.values(m);
        fn(
          m,
          fields.filter((v): v is Texture => v instanceof Texture),
        );
      }
    });
  each(source, (_, textures) => textures.forEach((t) => inUse.add(t.image)));
  out.traverse((c) => c instanceof Mesh && c.geometry.dispose());
  each(out, (m, textures) => {
    for (const t of textures) {
      t.dispose();
      if (
        typeof ImageBitmap !== 'undefined' &&
        t.image instanceof ImageBitmap &&
        !inUse.has(t.image)
      )
        t.image.close();
    }
    m.dispose();
  });
}

/**
 * The simplifier settings of an import, measured against `LEGACY_TUNING` at equal triangle counts on five stored models (docs/models.md, "Decimation quality"):
 * collapses put the vertex where the error is smallest (`update`), and a change of normal counts less than before against moving a corner.
 * The far level also sees uv and normal (`uvAware`), with heavier weights and `Permissive` (docs/models.md, "The far level of a baked model"): it may collapse across uv seams,
 * which is the only way it gets much lighter than the near level on an atlas, and the weights make it pick the seams where picture and shading hardly change. `error` stops it
 * when the next collapse would cost more than that (6 percent of the model), so a model that cannot go down to the preset keeps a far level that still looks like it.
 */
const IMPORT_TUNING = {
  near: { update: true, normalWeight: 0.25, uvWeight: 2 },
  far: {
    update: true,
    normalWeight: 1,
    uvWeight: 8,
    attrFlags: ['Sparse', 'Permissive'],
    error: 0.06,
  },
};

/** What an import may ask besides its detail. Everything is off unless asked: Split parts and the cars never pass any. */
export type ModelOptimiseOptions = {
  /** Drop the parts nobody can see from outside (drawer boxes, screws inside a closed carcass) before simplifying, so no triangle is spent on them. */
  interior?: boolean;
  /** Simplify with the settings every import had before `IMPORT_TUNING` (to compare the two). */
  legacySimplify?: boolean;
  /** Write 16 bit positions and uv and 8 bit normals (`model-quantise.utils.ts`). On unless `false`. */
  quantise?: boolean;
};

/**
 * The optimiser pipeline for a scene that is already parsed: merge per material, near and far levels, picture caps of `detail`, JPEG,
 * then the packed GLB. The scene is only read. `triangles` defaults to the scene's own count (files pass the count of their header).
 */
export async function optimiseModelRoot(
  root: Object3D,
  detail: ImportDetail,
  onStep?: (fraction: number, label: string) => void,
  triangles = countTriangles(root),
  options: ModelOptimiseOptions = {},
): Promise<ArrayBuffer> {
  let result: OptimiseResult | null = null;
  try {
    let scene = root;
    let goal = triangles;
    if (options.interior) {
      onStep?.(0, 'Looking for parts you cannot see');
      const stripped = await stripInterior(root);
      scene = stripped.root;
      goal = Math.max(1, triangles - stripped.removed);
    }
    result = await optimiseModel(
      scene,
      {
        ...importTargets(goal, detail),
        jpeg: true,
        uvAware: true,
        ...(options.legacySimplify ? {} : { tuning: IMPORT_TUNING }),
      },
      (f, label) => onStep?.(f * OPTIMISE_END, label),
    );
    onStep?.(OPTIMISE_END, 'Packing the file');
    await tick();
    if (options.quantise !== false) quantiseRoot(result.root);
    const glb = await exportGlb(result.root);
    await tick();
    return glb;
  } finally {
    if (result) freeResult(result.root, root);
  }
}

export async function optimiseModelFile(
  buf: ArrayBuffer,
  detail: ImportDetail,
  onStep?: (fraction: number, label: string) => void,
  options: ModelOptimiseOptions = {},
): Promise<OptimisedModel> {
  const before = glbStats(buf);
  if (!before) throw new Error(NOT_A_MODEL);
  if (before.triangles === 0) throw new Error(NOTHING);

  const large = before.triangles > LARGE_TRIANGLES;
  onStep?.(0, large ? LARGE_LABEL : 'Reading the model');
  if (large) await painted();
  const source = await parseModel(buf, 'glb');
  try {
    onStep?.(PARSE_END, 'Reading the model');
    const glb = await optimiseModelRoot(
      source.root,
      detail,
      (f, label) => onStep?.(PARSE_END + f * (1 - PARSE_END), label),
      before.triangles,
      options,
    );
    const after = glbStats(glb);
    if (!after) throw new Error('The optimised model could not be packed into a file.');
    onStep?.(1, 'Done');
    // a compressed input never stays: every later reader (the scene, a guest page, the thumbnails) would need the decoder
    return worse(after, before) && !needsDecoder(compressionOfGlb(buf))
      ? { glb: buf, before, after: before }
      : { glb, before, after };
  } finally {
    disposeTemplate(source);
  }
}
