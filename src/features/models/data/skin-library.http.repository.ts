import { injectable } from 'inversify';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import {
  fetchResourceFile,
  fetchResources,
  putResource,
  type ResourceList,
} from '@/core/services/db/db-resources.utils';
import { hashOf } from '@/core/utils/sha256.utils';
import { readMaterial } from '@/features/polyhaven/domain/polyhaven-material.utils';
import { SKIN_IMAGE } from '@/features/models/domain/model-skin.utils';
import { isSkinImage } from '@/features/models/domain/skin-library.utils';
import type {
  ISkinLibrary,
  MaterialPreview,
  SkinResource,
  SkinUploadResult,
} from '@/features/models/domain/skin-library.service.interface';
import {
  SKIN_NOT_SAVED_MESSAGE,
  SKIN_SNIFF_BYTES,
  SKIN_UNREADABLE_MESSAGE,
  skinIdOf,
  skinNameOf,
  skinSourceProblem,
  skinTargetSize,
} from '@/features/models/domain/skin-upload.utils';

const WEBP_QUALITY = 0.9;
const JPEG_QUALITY = 0.9;

/** The stored file's address: with its hash the browser keeps it for good (the id is content addressed, the hash only makes the URL unique). */
const fileUrl = (id: string, hash: string) =>
  `/api/db/resources/${encodeURIComponent(id)}${hash ? `?h=${hash}` : ''}`;

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * The chosen file redrawn at most `SKIN_IMAGE.maxPx` on its longest side and encoded: WebP, else JPEG (a browser that cannot encode WebP hands back PNG; the picture
 * is then drawn on white first, JPEG has no transparency). Null when the browser cannot open or draw it. The bitmap and canvas are released before returning.
 */
async function encode(file: File): Promise<Blob | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  try {
    const { w, h } = skinTargetSize(bitmap.width, bitmap.height);
    [canvas.width, canvas.height] = [w, h];
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    const webp = await toBlob(canvas, 'image/webp', WEBP_QUALITY);
    if (webp?.type === 'image/webp') return webp;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    const jpeg = await toBlob(canvas, 'image/jpeg', JPEG_QUALITY);
    return jpeg?.type === 'image/jpeg' ? jpeg : null;
  } finally {
    bitmap.close();
    [canvas.width, canvas.height] = [0, 0];
  }
}

/** The stored textures a model skin can wear, through /api/db/resources (kinds "material", "floor-photo" and "image" with `meta.use` "skin"). */
@injectable()
export class SkinLibraryHttpRepository implements ISkinLibrary {
  async list(): Promise<SkinResource[]> {
    const [materials, photos, images] = await Promise.all([
      fetchResources('material'),
      fetchResources('floor-photo'),
      fetchResources('image'),
    ]);
    const rows = (
      kind: SkinResource['kind'],
      list: ResourceList,
      keep: (meta: unknown) => boolean = () => true,
    ): SkinResource[] =>
      list.resources
        .filter((r) => keep(r.meta))
        .map((r) => ({ id: r.id, kind, name: r.name, createdAt: r.createdAt, url: fileUrl(r.id, r.hash) }));
    return [
      ...rows('material', materials),
      ...rows('floor-photo', photos),
      ...rows('image', images, isSkinImage),
    ];
  }

  async materialPreview(id: string): Promise<MaterialPreview | null> {
    const file = await fetchResourceFile(id).catch(() => null);
    const read = file ? readMaterial(new Uint8Array(file.buf)) : null;
    if (!read) return null;
    return {
      name: read.info.name,
      ...(read.info.scaleM ? { scaleM: read.info.scaleM } : {}),
      colour: new Blob([read.maps.diff.slice()], { type: 'image/jpeg' }),
    };
  }

  async upload(file: File): Promise<SkinUploadResult> {
    try {
      const head = new Uint8Array(await file.slice(0, SKIN_SNIFF_BYTES).arrayBuffer());
      const problem = skinSourceProblem(file.size, head);
      if (problem) return { ok: false, message: problem };
      const blob = await encode(file);
      if (!blob) return { ok: false, message: SKIN_UNREADABLE_MESSAGE };
      const id = skinIdOf(await hashOf(await blob.arrayBuffer()));
      const name = skinNameOf(file.name);
      await putResource({ id, kind: 'image', mime: blob.type, name, meta: SKIN_IMAGE.meta }, blob);
      return { ok: true, id, name };
    } catch (e) {
      if (e instanceof NetError)
        return { ok: false, message: 'The server cannot be reached, so the picture was not saved. Your model is unchanged.' };
      if (e instanceof ApiError)
        return { ok: false, message: `The server did not accept the picture: ${e.message} Your model is unchanged.` };
      return { ok: false, message: SKIN_NOT_SAVED_MESSAGE };
    }
  }
}
