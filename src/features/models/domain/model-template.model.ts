import type { Group, Vector3 } from 'three';

export type ModelExt = 'glb' | 'gltf';

/** An imported model file as the browser keeps it. */
export type StoredModel = { ext: ModelExt; buf: ArrayBuffer };

/** A parsed model: upright, standing on y = 0, centred on x/z, in the file's own units (metres). Placed pieces are clones of it. */
export type Template = { root: Group; size: Vector3 };

export type ThumbSize = { w: number; h: number };
