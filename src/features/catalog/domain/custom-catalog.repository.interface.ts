/** Key-value storage with the shape the persisted custom store needs; `bind` is told when another tab or the server changed the stored text. */
export type CustomCatalogStorage = {
  getItem(key: string): string | null | PromiseLike<string | null>;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  bind(onData: () => void): void;
};

/** Persistence port of the user's own pieces: one document in the server database with this browser's localStorage as the instant copy. */
export interface ICustomCatalogRepository {
  /** The document name, also the key the persisted state is written under. */
  readonly name: string;
  /** Version of the stored shape. */
  readonly version: number;
  storage(): CustomCatalogStorage;
}
