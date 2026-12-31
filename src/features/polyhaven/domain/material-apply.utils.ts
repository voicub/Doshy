// The browser's half of "use a Poly Haven texture": fetch the chosen texture through this server, keep it as a resource and make the plan's reference to it. The reference
// carries the colour Eco and Light draw instead of the picture, worked out ONCE here (the stored file is never decoded again for it). Browser module (canvas, fetch);
// the maths it uses is tested (src/features/floor-photo/domain/floor-photo-pixels.utils.ts `averageColour`, src/features/plans/domain/plan-materials.utils.ts `initialScaleM`).
import { fetchResources } from '@/core/services/db/db-resources.utils';
import { averageColour } from '@/features/floor-photo/domain/floor-photo-pixels.utils';
import { MATERIAL_DEFAULT_AVG, type MaterialRef } from './material-ref.utils';
import { PhRequestError } from './polyhaven.errors';
import { initialScaleM } from '@/features/plans/domain/plan-materials.utils';
import type { PhItem } from './polyhaven.utils';
import { getInjection } from '@/core/di/container';
import '@/features/polyhaven/domain/polyhaven.module';
import { POLYHAVEN_TYPES } from './polyhaven.types';
import type { IPolyHavenClient } from './polyhaven.repository.interface';
import { readMaterial } from './polyhaven-material.utils';
import { lruCache } from '@/core/utils/lru-cache.utils';

/** The colour picture is shrunk to this many pixels a side before it is averaged: a 1k JPEG averaged pixel by pixel costs a megapixel loop for the same colour. */
const SAMPLE = 16;

/** The average colour of the colour picture ("#rrggbb"), or the neutral grey when this browser cannot decode it (the texture still works; only Eco and Light look plainer). */
async function averageOf(jpeg: Uint8Array): Promise<string> {
  try {
    const bitmap = await createImageBitmap(new Blob([jpeg.slice()], { type: 'image/jpeg' }));
    try {
      const canvas = document.createElement('canvas');
      canvas.width = SAMPLE;
      canvas.height = SAMPLE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return MATERIAL_DEFAULT_AVG;
      ctx.drawImage(bitmap, 0, 0, SAMPLE, SAMPLE);
      const { data } = ctx.getImageData(0, 0, SAMPLE, SAMPLE);
      canvas.width = 0; // free the pixels now
      return averageColour({ data, w: SAMPLE, h: SAMPLE });
    } finally {
      bitmap.close();
    }
  } catch {
    return MATERIAL_DEFAULT_AVG;
  }
}

const names = lruCache<string, string>(2000); // names of the owner's stored textures: strings only, newest 2000
let loading: Promise<void> | null = null;

/** The name a stored texture was kept under (for the inspector), or null when the server has no such texture. One list is fetched and remembered. */
export async function materialNameOf(resourceId: string): Promise<string | null> {
  if (names.get(resourceId) === undefined) {
    loading ??= fetchResources('material')
      .then((r) => r.resources.forEach((x) => names.set(x.id, x.name)))
      .catch(() => undefined)
      .finally(() => {
        loading = null;
      });
    await loading;
  }
  return names.get(resourceId) ?? null;
}

/**
 * Downloads `item`'s texture, keeps it as a resource (the same texture is stored once) and returns the reference to wear: its real size from the file (else the listing's, else
 * 1 m), no turn, and the average colour. Throws a plain sentence when the download or the file fails (the browse dialog shows it).
 */
export async function useTexture(item: PhItem): Promise<MaterialRef> {
  const client = getInjection<IPolyHavenClient>(POLYHAVEN_TYPES.Client);
  const bytes = await client.download('material', item.id);
  const read = readMaterial(new Uint8Array(bytes));
  if (!read) throw new PhRequestError('Poly Haven sent a texture this app could not read.', false);
  const resourceId = await client.keepAsResource('material', item, bytes);
  names.set(resourceId, read.info.name);
  return {
    resourceId,
    scaleM: initialScaleM(read.info.scaleM, item.dims),
    rotation: 0,
    avg: await averageOf(read.maps.diff),
  };
}
