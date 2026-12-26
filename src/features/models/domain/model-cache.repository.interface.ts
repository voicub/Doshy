import type { StoredModel } from './model-template.model';

/** This browser's own copy of the model files (IndexedDB). `put` rejects when the browser cannot keep it; `get` is undefined for a model not kept (or storage unavailable). */
export interface IModelCache {
  put(id: string, m: StoredModel): Promise<void>;
  get(id: string): Promise<StoredModel | undefined>;
  /** True when this browser keeps the model (a key lookup: the file itself is not read). Never rejects. */
  has(id: string): Promise<boolean>;
  /** Never rejects: a copy that cannot be removed is not worth an error. */
  delete(id: string): Promise<void>;
}
