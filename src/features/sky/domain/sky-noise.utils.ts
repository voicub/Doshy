// Tileable soft noise for the sky's cloud layer (src/features/sky/presentation/sky-backdrop.tsx): made once into a small texture, then the shader slides over it. Pure and deterministic.

const OCTAVES = [4, 8, 16, 32]; // lattice cells per tile of each layer: every one divides the tile, so the whole sum repeats seamlessly
const CONTRAST = 1.9; // fractal sums crowd around 0.5: stretched, the clouds get real gaps and real mass

/** A lattice value 0..1 for an integer cell (an integer hash: no sine tricks, the same on every machine). */
function cell(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed + 1, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number): number => t * t * (3 - 2 * t);

/** Value noise of one layer: `u`, `v` in tiles (period 1), `n` cells per tile. */
function layer(u: number, v: number, n: number, seed: number): number {
  const x = u * n;
  const y = v * n;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const x0 = ((Math.floor(x) % n) + n) % n;
  const y0 = ((Math.floor(y) % n) + n) % n;
  const x1 = (x0 + 1) % n;
  const y1 = (y0 + 1) % n;
  const sx = fade(fx);
  const top = cell(x0, y0, seed) + (cell(x1, y0, seed) - cell(x0, y0, seed)) * sx;
  const bottom = cell(x0, y1, seed) + (cell(x1, y1, seed) - cell(x0, y1, seed)) * sx;
  return top + (bottom - top) * fade(fy);
}

/** Cloud density 0..1 at a point of the tile (u, v in tiles; the noise repeats every 1). */
export function cloudNoiseAt(u: number, v: number): number {
  let sum = 0;
  let norm = 0;
  let amp = 1;
  for (let o = 0; o < OCTAVES.length; o++) {
    sum += layer(u, v, OCTAVES[o], o * 7919) * amp;
    norm += amp;
    amp *= 0.55;
  }
  return Math.min(1, Math.max(0, (sum / norm - 0.5) * CONTRAST + 0.5));
}

/** `size` x `size` bytes of cloud density, row by row (a tile that repeats in both directions). */
export function cloudNoiseTexels(size: number): Uint8Array {
  const out = new Uint8Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      out[y * size + x] = Math.round(cloudNoiseAt(x / size, y / size) * 255);
  return out;
}
