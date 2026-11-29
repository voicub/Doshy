/** The stored file of a Poly Haven material, as the scene reads it to build the textures of a floor, wall or garden surface. */
export type MaterialFile = { buf: ArrayBuffer };

export interface IMaterialFileRepository {
  /** The file's bytes, or null when this server (or the shared link's) no longer has it. Rejects when the transfer fails. */
  read(id: string): Promise<MaterialFile | null>;
}
