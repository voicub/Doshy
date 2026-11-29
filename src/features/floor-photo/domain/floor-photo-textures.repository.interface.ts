/** The stored floor textures (resources of kind "floor-photo") on the server. */
export interface IFloorPhotoTexturesRepository {
  /** Stores a texture under `id`; the server keeps one copy of the same bytes. */
  put(texture: { id: string; mime: string; meta: object }, body: BodyInit): Promise<void>;
  /** The stored bytes and type, or null when the server does not have the texture. */
  getFile(id: string): Promise<{ mime: string; buf: ArrayBuffer } | null>;
  /** The ids of every stored floor texture. */
  listIds(): Promise<string[]>;
}
