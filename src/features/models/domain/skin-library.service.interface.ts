/** A stored picture the texture library can offer: a Poly Haven material, a floor photo, or a picture the owner uploaded for a model. */
export type SkinResource = {
  id: string;
  kind: 'material' | 'floor-photo' | 'image';
  name: string;
  createdAt: number;
  /** Where the stored file can be shown from (a picture; for a material the whole texture file, use `materialPreview`). */
  url: string;
};

/** What a stored Poly Haven material shows in the library: its name and real size from the file header, and its colour picture. */
export type MaterialPreview = { name: string; scaleM?: number; colour: Blob };

export type SkinUploadResult =
  { ok: true; id: string; name: string } | { ok: false; message: string };

/** The owner's stored textures for model skins (browser side, through /api/db/resources). */
export interface ISkinLibrary {
  /** Every material, floor photo and model-skin upload on this server. Rejects when the server cannot be reached. */
  list(): Promise<SkinResource[]>;
  /** The header and colour picture of a stored material, or null when the server has no such file or it cannot be read. */
  materialPreview(id: string): Promise<MaterialPreview | null>;
  /** Checks, downsizes and stores a chosen picture (the same picture is stored once). Never throws: the message is plain words. */
  upload(file: File): Promise<SkinUploadResult>;
}
