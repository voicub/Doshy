import { createTileJob } from '@/features/polyhaven/domain/pbr-tiles.utils';
import { lookOf, type SkinLook } from '@/features/models/domain/model-skin-looks.utils';

const SIZE = 64;
const cache = new Map<string, string | null>();

function draw(kind: SkinLook['kind'], colour: string): string | null {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  const c = ctx.canvas;
  c.width = c.height = SIZE;
  const job = createTileJob(kind, SIZE);
  job.run(Infinity, () => 0); // 64 x 64 is a few milliseconds: no need to slice it
  const hex = Number.parseInt(colour.slice(1), 16);
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const img = ctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = (job.albedo[i] * r) / 255;
    img.data[i + 1] = (job.albedo[i + 1] * g) / 255;
    img.data[i + 2] = (job.albedo[i + 2] * b) / 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.8);
}

/**
 * A 64 px picture (a data address) of a procedural look: its tile drawn once with the same recipe the model gets, times the look's colour. Cached for the session, so
 * the picker draws each look once. Null when the look is unknown or this browser cannot draw it.
 */
export function skinLookThumb(id: string): string | null {
  if (cache.has(id)) return cache.get(id) ?? null;
  const look = lookOf(id);
  const url = look && typeof document !== 'undefined' ? draw(look.kind, look.colour) : null;
  cache.set(id, url);
  return url;
}
