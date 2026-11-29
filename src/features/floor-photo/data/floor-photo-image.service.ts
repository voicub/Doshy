import { inject, injectable } from "inversify";
import { ApiError, NetError } from "@/core/services/db/db-http.utils";
import { hashOf } from "@/core/utils/sha256.utils";
import { FLOOR_PHOTO_TYPES } from "@/features/floor-photo/domain/floor-photo.types";
import { MAX_FLOOR_PHOTO_BYTES, floorPhotoIdOf } from "@/features/floor-photo/domain/floor-photo.model";
import type { Kept, Picture } from "@/features/floor-photo/domain/floor-photo-image.model";
import type { IFloorPhotoImageService } from "@/features/floor-photo/domain/floor-photo-image.service.interface";
import type { IFloorPhotoTexturesRepository } from "@/features/floor-photo/domain/floor-photo-textures.repository.interface";
import type { Built, Pixels } from "@/features/floor-photo/domain/floor-photo-pixels.utils";
import { MAX_SOURCE_BYTES, NOT_A_PICTURE_MESSAGE, PDF_MESSAGE, TOO_BIG_MESSAGE, fitSize } from "@/features/trace/domain/trace-upload.utils";

// The browser's half of "use a photo of my floor": opening the chosen picture and storing the finished texture. The maths between the two is src/features/floor-photo/domain/floor-photo-pixels.utils.ts.

/** The longest side the chosen photo is worked at: a close-up of a floor crops to 1024 px from a 2048 px picture, and a 12 MP phone photo never sits in memory whole. */
const WORK_SIDE = 2048;
const WEBP_QUALITY = 0.92;

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("decode"));
    img.src = url;
  });

type Decoded = { source: CanvasImageSource; w: number; h: number; free: () => void };

/** The file as something a canvas can draw: an ImageBitmap (turned upright by its EXIF orientation), else an <img> for the formats only the page can draw. */
async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, w: bmp.width, h: bmp.height, free: () => bmp.close() };
    } catch {
      /* some formats the browser draws in an <img> but cannot make a bitmap of: try that */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return { source: img, w: img.naturalWidth, h: img.naturalHeight, free: () => { img.src = ""; URL.revokeObjectURL(url); } };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

@injectable()
export class FloorPhotoImageService implements IFloorPhotoImageService {
  constructor(@inject(FLOOR_PHOTO_TYPES.TexturesRepository) private readonly textures: IFloorPhotoTexturesRepository) {}

  /** Opens a chosen photo, scaled to at most 2048 px on its long side. Throws an Error whose message is plain words for the person. */
  async openPicture(file: File): Promise<Picture> {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) throw new Error(PDF_MESSAGE);
    if (file.size > MAX_SOURCE_BYTES) throw new Error(TOO_BIG_MESSAGE);
    if (file.type && !file.type.startsWith("image/")) throw new Error(NOT_A_PICTURE_MESSAGE);
    let d: Decoded;
    try {
      d = await decode(file);
    } catch {
      throw new Error("This picture could not be opened. Try a JPG or PNG.");
    }
    try {
      const { w, h } = fitSize(d.w, d.h, WORK_SIDE);
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [w, h];
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("This picture could not be prepared. Try a smaller one.");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(d.source, 0, 0, w, h);
      return { canvas, w, h, free: () => { [canvas.width, canvas.height] = [0, 0]; } };
    } finally {
      d.free();
    }
  }

  pixelsOf(p: Picture): Pixels {
    const ctx = p.canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This picture could not be read.");
    const { data, width, height } = ctx.getImageData(0, 0, p.w, p.h);
    return { data, w: width, h: height };
  }

  canvasOf(p: Pixels): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [p.w, p.h];
    canvas.getContext("2d")?.putImageData(new ImageData(p.data, p.w, p.h), 0, 0);
    return canvas;
  }

  /**
   * Stores a finished texture on the server as a content-addressed resource (the same texture is stored once; a plan copy or file import finds it again) and returns the
   * floor photo that points at it. WebP where the browser can encode it, else PNG (the browser says which by the blob's type). The plan is not touched here.
   */
  async keepTexture(built: Built, scaleM: number): Promise<Kept> {
    const canvas = this.canvasOf(built.pixels);
    try {
      const blob = await toBlob(canvas, "image/webp", WEBP_QUALITY);
      if (!blob || (blob.type !== "image/webp" && blob.type !== "image/png")) return { ok: false, message: "The floor picture could not be prepared. Try a different photo." };
      if (blob.size > MAX_FLOOR_PHOTO_BYTES) return { ok: false, message: "The floor picture is too big to keep. Try a smaller patch." };
      const resourceId = floorPhotoIdOf(await hashOf(await blob.arrayBuffer()));
      await this.textures.put({ id: resourceId, mime: blob.type, meta: { use: "floor-photo", size: built.pixels.w } }, blob);
      return { ok: true, photo: { resourceId, scaleM, rotation: 0, avg: built.avg } };
    } catch (e) {
      if (e instanceof NetError) return { ok: false, message: "The server cannot be reached, so the photo was not saved. Your plan is unchanged." };
      if (e instanceof ApiError) return { ok: false, message: `The server did not accept the photo: ${e.message} Your plan is unchanged.` };
      return { ok: false, message: "The photo could not be saved. Your plan is unchanged." };
    } finally {
      [canvas.width, canvas.height] = [0, 0];
    }
  }

  /** The stored picture drawn at `size` x `size`. Null when the server no longer has it or the browser cannot decode it. The bitmap and canvas are released before returning. */
  async texturePixels(id: string, size: number): Promise<Pixels | null> {
    const file = await this.textures.getFile(id);
    if (!file) return null;
    const bmp = await createImageBitmap(new Blob([file.buf], { type: file.mime }));
    try {
      await pause();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [size, size];
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bmp, 0, 0, size, size); // the stored texture is square: this is a plain scale to the tier's size
      const { data } = ctx.getImageData(0, 0, size, size);
      [canvas.width, canvas.height] = [0, 0];
      return { data, w: size, h: size };
    } finally {
      bmp.close();
    }
  }
}
