import type { Kept, Picture } from '@/features/floor-photo/domain/floor-photo-image.model';
import type { Built, Pixels } from '@/features/floor-photo/domain/floor-photo-pixels.utils';

/** The browser's half of "use a photo of my floor": opening the chosen picture, reading pixels and storing the finished texture. */
export interface IFloorPhotoImageService {
  /** Opens a chosen photo, scaled to at most 2048 px on its long side. Throws an Error whose message is plain words for the person. */
  openPicture(file: File): Promise<Picture>;
  /** All the picture's pixels (for the crop). */
  pixelsOf(picture: Picture): Pixels;
  /** Pixels drawn onto a new canvas. The caller empties it when done. */
  canvasOf(pixels: Pixels): HTMLCanvasElement;
  /** Stores a finished texture as a content-addressed resource and returns the floor photo that points at it. The plan is not touched. */
  keepTexture(built: Built, scaleM: number): Promise<Kept>;
  /** The stored picture drawn at `size` x `size`. Null when the server no longer has it or the browser cannot decode it. */
  texturePixels(id: string, size: number): Promise<Pixels | null>;
}
