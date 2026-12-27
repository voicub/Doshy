import { Box3, Group, LoadingManager, Mesh, Texture, Vector3, type Object3D } from 'three';
import { clone as cloneWithSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { errorMessage, isRecord } from '@/core/utils/guards.utils';
import { textureTarget } from './model-budget.utils';
import { compressionOf, compressionOfGlb, type Compression } from './model-compression.utils';
import { DRACO_PATH, isLoaderSentence, parseGltf } from './model-loader.utils';
import type { ModelExt, Template } from './model-template.model';

/**
 * Reads imported .glb / .gltf files in the browser. Safety: the file is parsed here and nowhere else; anything it points at
 * outside itself (web addresses, other files) is refused, and lights and cameras it carries are dropped.
 */
const NO_EXTERNAL =
  'This .gltf points to other files (textures or a .bin). Export it as a single .glb and import that.';
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Parse a file into a template: upright, standing on y = 0, centred on x/z, in the file's own units (metres). */
export async function parseModel(buf: ArrayBuffer, ext: ModelExt): Promise<Template> {
  let data: ArrayBuffer | string = buf;
  let compression: Compression = compressionOfGlb(buf);
  if (ext === 'gltf' || new Uint8Array(buf, 0, 4).join() !== '103,108,84,70') {
    data = new TextDecoder().decode(buf);
    let json: { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
    try {
      json = JSON.parse(data);
    } catch {
      throw new Error('That does not look like a 3D model file.');
    }
    compression = compressionOf(json);
    if (
      [...(json.buffers ?? []), ...(json.images ?? [])].some(
        (x) => x.uri && !x.uri.startsWith('data:'),
      )
    )
      throw new Error(NO_EXTERNAL);
  }
  await tick(); // let the "reading" message paint before the parser takes the main thread
  const manager = new LoadingManager();
  // the decoder files of a compressed model are this app's own (public/draco): they pass the filter below, everything else a file points at is refused
  manager.setURLModifier((url) =>
    url.startsWith('data:') || url.startsWith('blob:') || url.includes(DRACO_PATH) ? url : PIXEL,
  );
  let gltf;
  try {
    gltf = await parseGltf(data, manager, compression);
  } catch (e) {
    const msg = errorMessage(e);
    // the sentences of the loader are already plain (KTX2, a compressed model that could not be decoded); anything else is a file that is not a model
    throw new Error(
      isLoaderSentence(msg) ? msg : 'Could not read this 3D model. Is it a valid .glb or .gltf?',
    );
  }
  const scene = gltf.scene;
  const drop: Object3D[] = [];
  scene.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
    else if ('isLight' in o || 'isCamera' in o) drop.push(o);
  });
  for (const o of drop) o.removeFromParent();
  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene);
  if (box.isEmpty()) throw new Error('This file has no 3D shapes in it.');
  const size = box.getSize(new Vector3());
  const mid = box.getCenter(new Vector3());
  scene.position.set(-mid.x, -box.min.y, -mid.z);
  const root = new Group();
  root.add(scene);
  return { root, size };
}

const closeBitmap = (t: Texture) => {
  if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close();
};

/** Free the memory a template holds (geometries, materials, their textures and the decoded pictures). */
export function disposeTemplate(t: Template) {
  t.root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      const fields: unknown[] = Object.values(mat);
      for (const v of fields) {
        if (!(v instanceof Texture)) continue;
        v.dispose();
        closeBitmap(v);
      }
      mat.dispose();
    }
  });
}

/**
 * A copy of a template for one placed piece (cheap: shares geometry and materials with the template). With a `level`, a file that has
 * both a "near" and a "far" group keeps only that one in the copy, so the choice is made here and drawing costs nothing extra; without
 * one (the car viewer switches levels itself) the copy keeps both.
 */
export function instanceOf(t: Template, level?: 'near' | 'far'): Object3D {
  const copy = cloneWithSkeleton(t.root);
  const [near, far] = [copy.getObjectByName('near'), copy.getObjectByName('far')];
  if (level && near && far) (level === 'far' ? near : far).removeFromParent();
  return copy;
}

const sideOf = (v: unknown) => (typeof v === 'number' ? v : 0);

/** The size a texture's picture should be redrawn at to fit `px`, or null when it already fits (or has no measurable picture). Never enlarges. */
export function textureCap(t: Texture, px: number): [number, number] | null {
  const img: unknown = t.image;
  if (!isRecord(img)) return null;
  const [w, h] = [
    sideOf(img.naturalWidth) || sideOf(img.width),
    sideOf(img.naturalHeight) || sideOf(img.height),
  ];
  return w > 0 && h > 0 && Math.max(w, h) > px ? textureTarget(w, h, px) : null;
}

/** Every different texture of a template, grouped by the picture they share (a glTF sampler variant is a clone on the same picture). */
function texturesByPicture(t: Template): Map<Texture['source'], Texture[]> {
  const out = new Map<Texture['source'], Texture[]>();
  t.root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      const fields: unknown[] = Object.values(mat);
      for (const v of fields) {
        if (!(v instanceof Texture)) continue;
        const same = out.get(v.source) ?? [];
        if (!same.includes(v)) out.set(v.source, [...same, v]);
      }
    }
  });
  return out;
}

/**
 * Redraws every picture of the template whose longest side exceeds `px` at the size `textureCap` gives. `createImageBitmap` does the
 * work off the main thread; a browser without it, or a picture it cannot take (compressed data), is left as it is. The template is
 * expected to be fresh (not yet drawn), so the smaller picture is the only one that ever reaches the GPU.
 */
export async function shrinkTemplateTextures(t: Template, px: number): Promise<void> {
  if (typeof createImageBitmap === 'undefined') return;
  for (const [source, textures] of texturesByPicture(t)) {
    const cap = textureCap(textures[0], px);
    if (!cap) continue;
    try {
      const picture = textures[0].image as ImageBitmapSource; // a sized picture (textureCap checked); anything createImageBitmap cannot read throws below
      const small = await createImageBitmap(picture, {
        resizeWidth: cap[0],
        resizeHeight: cap[1],
        resizeQuality: 'high',
        premultiplyAlpha: 'none', // as the glTF loader decodes them
        colorSpaceConversion: 'none',
      });
      const big: unknown = source.data;
      source.data = small;
      for (const tex of textures) tex.needsUpdate = true;
      if (typeof ImageBitmap !== 'undefined' && big instanceof ImageBitmap) big.close();
    } catch {
      // a picture createImageBitmap cannot read stays full size
    }
  }
}

/** Sets the anisotropic filtering level of every picture a template's materials use (the quality tier's `anisotropy`; the GPU clamps it to what it supports). Returns how many pictures changed. */
export function setTemplateAnisotropy(t: Template, level: number): number {
  const seen = new Set<Texture>();
  t.root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      for (const v of Object.values<unknown>(m)) if (v instanceof Texture) seen.add(v);
  });
  let changed = 0;
  for (const tex of seen)
    if (tex.anisotropy !== level) {
      tex.anisotropy = level;
      changed++;
    }
  return changed;
}
