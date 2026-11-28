import { pow2Size } from '@/features/site/domain/site-photo-math.utils';
import type { SitePhoto } from '@/features/site/domain/site-photo.model';

/** A copy of the photo for use as a texture: width and height rounded up to a power of two, at most 2048 px. The same area as `photo.bounds` (stretched a little when rounding). */
export function groundTexture(photo: SitePhoto): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = pow2Size(photo.canvas.width);
  out.height = pow2Size(photo.canvas.height);
  const ctx = out.getContext('2d');
  if (!ctx) return photo.canvas;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo.canvas, 0, 0, out.width, out.height);
  return out;
}
