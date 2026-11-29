// The surface of a floor texture read from its pixels: brightness, a rough guess at roughness and the normal map (built in time slices so no frame is held up). Pure.
//
import { clamp } from '@/core/utils/math-util.utils';
import type { Pixels } from '@/features/floor-photo/domain/floor-photo-pixels.utils';

/** Brightness 0..1 of every pixel (Rec. 709 weights on the stored values: a height map, not a measurement of light). */
export function lumaPlane(p: Pixels): Float32Array {
  const out = new Float32Array(p.w * p.h);
  for (let i = 0; i < out.length; i++)
    out[i] =
      (0.2126 * p.data[i * 4] + 0.7152 * p.data[i * 4 + 1] + 0.0722 * p.data[i * 4 + 2]) / 255;
  return out;
}

export const ROUGHNESS_RANGE = { min: 0.45, max: 0.9 } as const;
const BUSY = 25; // mean brightness step (0..255) between neighbours past which a surface counts as fully rough

/**
 * A rough guess at how matt the floor is, from how busy its fine detail is: smooth glazed tile or varnished boards change little from pixel to pixel (shiny), carpet,
 * stone and worn wood change a lot (matt). 0.45 .. 0.9, in the range the app's own floors use. It cannot see a reflection, so it is only a starting guess.
 * Looks at every second pixel.
 */
export function estimateRoughness(p: Pixels): number {
  const l = lumaPlane(p);
  let sum = 0;
  let n = 0;
  for (let y = 0; y + 2 < p.h; y += 2) {
    for (let x = 0; x + 2 < p.w; x += 2) {
      const i = y * p.w + x;
      sum += Math.abs(l[i + 1] - l[i]) + Math.abs(l[i + p.w] - l[i]);
      n += 2;
    }
  }
  const step = n ? (sum / n) * 255 : 0;
  return (
    ROUGHNESS_RANGE.min + (ROUGHNESS_RANGE.max - ROUGHNESS_RANGE.min) * clamp(step / BUSY, 0, 1)
  );
}

export type NormalJob = {
  /** RGBA bytes of a tangent-space normal map (rows from the bottom up when the input was), filled as `run` goes. */
  readonly data: Uint8Array;
  readonly done: boolean;
  /** Works for at most `budgetMs` (checked every few rows); true while there is more to do. */
  run(budgetMs: number, now: () => number): boolean;
};

const ROWS_PER_CHECK = 8;

/**
 * A normal map made from the picture's brightness (brighter = higher): Sobel slopes, the picture wrapping round so the map repeats like the colour does. `strength`
 * is how steep the relief is (1 = soft, 3 = deep). Rows are in the order of the input; a texture's rows run from v = 0 up, which is the order of an image's rows too.
 */
export function createNormalJob(p: Pixels, strength = 2): NormalJob {
  const { w, h } = p;
  const l = lumaPlane(p);
  const data = new Uint8Array(w * h * 4);
  const k = strength * 2; // luma spans 0..1 and a Sobel sum spans about 8: this keeps `strength` 1 gentle
  let row = 0;
  const at = (x: number, y: number) => l[((y + h) % h) * w + ((x + w) % w)];
  const doRow = (y: number) => {
    for (let x = 0; x < w; x++) {
      const dx =
        at(x + 1, y - 1) +
        2 * at(x + 1, y) +
        at(x + 1, y + 1) -
        at(x - 1, y - 1) -
        2 * at(x - 1, y) -
        at(x - 1, y + 1);
      const dy =
        at(x - 1, y + 1) +
        2 * at(x, y + 1) +
        at(x + 1, y + 1) -
        at(x - 1, y - 1) -
        2 * at(x, y - 1) -
        at(x + 1, y - 1);
      const nx = -dx * k;
      const ny = -dy * k;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const o = (y * w + x) * 4;
      data[o] = (nx * inv * 0.5 + 0.5) * 255 + 0.5; // + 0.5: a typed array truncates, and a flat surface must come out as exactly (128, 128, 255)
      data[o + 1] = (ny * inv * 0.5 + 0.5) * 255 + 0.5;
      data[o + 2] = (inv * 0.5 + 0.5) * 255 + 0.5;
      data[o + 3] = 255;
    }
  };
  return {
    data,
    get done() {
      return row >= h;
    },
    run(budgetMs, now) {
      const start = now();
      while (row < h) {
        for (let i = 0; i < ROWS_PER_CHECK && row < h; i++) doRow(row++);
        if (now() - start >= budgetMs) break;
      }
      return row < h;
    },
  };
}

/** The whole normal map at once (tests, and small textures). */
export function normalMap(p: Pixels, strength = 2): Uint8Array {
  const job = createNormalJob(p, strength);
  job.run(Infinity, () => 0);
  return job.data;
}
