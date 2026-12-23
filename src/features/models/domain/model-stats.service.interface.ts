import type { ModelStats } from './model-finder.model';

/** What stored models cost the renderer (triangles, draw calls, picture memory), read from the files on this device. */
export interface IModelStats {
  /** The cost of a stored model, or null when the file is not on this device or is not a readable GLB. Remembered per id until `forget`. */
  stats(id: string): Promise<ModelStats | null>;
  /** Drops what is remembered for a model (it was replaced or deleted). */
  forget(id: string): void;
}
