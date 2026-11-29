// The layout of a living backdrop (docs/mobile.md, "Look"): where the drifting colour blobs and the stars sit, decided by the look's seed so the same look always paints
// the same sky. Pure: a small seeded generator, no browser.

/** mulberry32: a tiny seeded generator, 0 <= n < 1. */
export function seeded(seed: number): () => number {
  let a = Math.trunc(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Blob = {
  /** centre, % of the page */ x: number;
  y: number;
  /** diameter, % of the page width */ size: number;
  /** which colour: 0 accent, 1 second accent, 2 a page colour */ tone: 0 | 1 | 2;
  /** how far it drifts, % of its own size */ dx: number;
  dy: number;
  /** seconds for one drift there and back, as a share of the look's cycle (0.6..1.4) */ pace: number;
  /** seconds to start early so the blobs are not in step */ delay: number;
};

const TONES = [0, 1, 2, 0, 1] as const;

/** `count` blobs, spread over the page (no two on the same spot) so the mesh has no empty corner. */
export function backdropBlobs(seed: number, count: number): Blob[] {
  const next = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    // a rough 3x2 grid of cells, shuffled by the seed, so the blobs cover the page
    const col = (i * 2 + Math.floor(next() * 2)) % 3;
    const row = i % 2;
    return {
      x: Math.round((col + 0.2 + next() * 0.6) * (100 / 3)),
      y: Math.round((row + 0.15 + next() * 0.7) * 50),
      size: Math.round(70 + next() * 50),
      tone: TONES[i % TONES.length],
      dx: Math.round((next() - 0.5) * 60),
      dy: Math.round((next() - 0.5) * 50),
      pace: Math.round((0.6 + next() * 0.8) * 100) / 100,
      delay: -Math.round(next() * 40),
    };
  });
}

export type Star = {
  /** % of the page */ x: number;
  y: number;
  /** px radius */ r: number;
  /** opacity 0.25..1 */ o: number;
  /** twinkle group: stars of a group blink together, the groups are out of step */ g: 0 | 1 | 2;
};

/** `count` stars: mostly small and dim, a few bright. */
export function starfield(seed: number, count: number): Star[] {
  const next = seeded(seed ^ 0x9e3779b9);
  return Array.from({ length: count }, () => {
    const big = next() > 0.9;
    return {
      x: Math.round(next() * 1000) / 10,
      y: Math.round(next() * 1000) / 10,
      r: Math.round((big ? 1.4 + next() * 0.8 : 0.5 + next() * 0.7) * 10) / 10,
      o: Math.round((big ? 0.8 + next() * 0.2 : 0.25 + next() * 0.45) * 100) / 100,
      g: Math.floor(next() * 3) as 0 | 1 | 2,
    };
  });
}

/** How many blobs / stars a tier may draw: the look's intensity scales it, Balanced draws fewer. */
export function backdropCount(
  kind: 'blobs' | 'stars',
  tier: 'eco' | 'low' | 'medium' | 'high' | 'ultra',
): number {
  const full = kind === 'blobs' ? 5 : 70;
  if (tier === 'ultra' || tier === 'high') return full;
  return tier === 'medium' ? Math.ceil(full * 0.6) : Math.ceil(full * 0.4);
}
