import type { StoredModel } from './model-template.model';

/**
 * Imported 3D model files. The server database keeps them (resources, kind "model"); this browser's IndexedDB is a read-through copy, so a model
 * loads instantly and still works while the server is down. A model saved while the server is unreachable is kept here and sent when it is back.
 */
export interface IModelStore {
  /** Keeps a model: in this browser at once, and in the database. Throws a readable Error when the server refuses it (too big, no room). `name` is what the Data panel lists it as. */
  put(id: string, m: StoredModel, name?: string): Promise<void>;
  /** A stored model, from this browser's copy or else from the server (and then copied here); a guest reads it from the link's own route. undefined when nobody has it. */
  get(id: string): Promise<StoredModel | undefined>;
  /** True when this browser already keeps the model, so `get` will not need the network (always false on a guest page). Never rejects. */
  has(id: string): Promise<boolean>;
  delete(id: string): Promise<void>;
  /** Sends what was saved or deleted while the server was out of reach. Stops quietly at the first sign it still is. */
  retryPending(): Promise<void>;
  /** The one-time move: models this browser has (for these ids) that the server does not are sent. Best effort. */
  syncModels(ids: string[]): Promise<void>;
}
