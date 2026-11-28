import { Box3, Group, LoadingManager, Mesh, Texture, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneWithSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { errorMessage } from '@/core/utils/guards.utils';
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
  if (ext === 'gltf' || new Uint8Array(buf, 0, 4).join() !== '103,108,84,70') {
    data = new TextDecoder().decode(buf);
    let json: { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
    try {
      json = JSON.parse(data);
    } catch {
      throw new Error('That does not look like a 3D model file.');
    }
    if (
      [...(json.buffers ?? []), ...(json.images ?? [])].some(
        (x) => x.uri && !x.uri.startsWith('data:'),
      )
    )
      throw new Error(NO_EXTERNAL);
  }
  await tick(); // let the "reading" message paint before the parser takes the main thread
  const manager = new LoadingManager();
  manager.setURLModifier((url) =>
    url.startsWith('data:') || url.startsWith('blob:') ? url : PIXEL,
  );
  let gltf;
  try {
    gltf = await new GLTFLoader(manager).parseAsync(data, '');
  } catch (e) {
    const msg = errorMessage(e);
    throw new Error(
      /draco|meshopt|ktx|basis/i.test(msg)
        ? 'This model uses compression this app cannot read yet. Re-export it without compression.'
        : 'Could not read this 3D model. Is it a valid .glb or .gltf?',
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

/** Free the GPU memory a template holds (geometries, materials and their textures). */
export function disposeTemplate(t: Template) {
  t.root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      const fields: unknown[] = Object.values(mat);
      for (const v of fields) if (v instanceof Texture) v.dispose();
      mat.dispose();
    }
  });
}

/** A copy of a template for one placed piece (cheap: shares geometry and materials with the template). */
export const instanceOf = (t: Template): Object3D => cloneWithSkeleton(t.root);
