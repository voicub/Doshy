import type { Texture } from 'three';

const SIZE = 40;

type Drawable = CanvasImageSource & { width: number; height: number };
const drawable = (v: unknown): v is Drawable =>
  !!v &&
  typeof v === 'object' &&
  'width' in v &&
  'height' in v &&
  typeof v.width === 'number' &&
  typeof v.height === 'number' &&
  v.width > 0 &&
  v.height > 0;

/** A 40 px JPEG data address of a texture's picture (what the colour list shows beside a textured material), or null when it cannot be drawn. */
export function textureThumb(t: Texture): string | null {
  const img: unknown = t.image;
  if (typeof document === 'undefined' || !drawable(img)) return null;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    return c.toDataURL('image/jpeg', 0.7);
  } catch {
    return null; // a picture that is gone (freed) or not drawable: the chip shows the colour only
  }
}
