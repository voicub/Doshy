import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { FLOORS, WALLS } from '@/features/polyhaven/domain/materials.utils';
import { rngOf } from '@/core/utils/math-util.utils';
import type { FloorKind, WallStyle } from '@/features/plans/domain/plan.model';
import { PAINTERS, SIZE, type TexKind } from './texture-painters.utils';

// The canvases, base textures and swatches built from the painters of texture-painters.utils.ts; each kind is drawn once and kept.

/** Metres of world space covered by one texture tile. */
export const tileM = (kind: TexKind): number =>
  kind in FLOORS ? FLOORS[kind as FloorKind].tileM : WALLS[kind as WallStyle].tileM;

const canvases = new Map<TexKind, HTMLCanvasElement>();
const base = new Map<TexKind, CanvasTexture>();

function context2d(c: HTMLCanvasElement) {
  const g = c.getContext('2d');
  if (!g) throw new Error('This browser cannot draw textures.');
  return g;
}

/** The drawn grey texture of a material (one per kind, kept: there are only a few dozen of them). */
function canvasOf(kind: TexKind) {
  let c = canvases.get(kind);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = SIZE;
    PAINTERS[kind](context2d(c), rngOf(kind.length * 7919));
    canvases.set(kind, c);
  }
  return c;
}

/** Every tiled clone in use, so the filter can be changed on all of them at once (a clone leaves the set when it is disposed). */
const live = new Set<Texture>();
let smooth = false;

function baseTexture(kind: TexKind) {
  let t = base.get(kind);
  if (!t) {
    t = new CanvasTexture(canvasOf(kind));
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = smooth ? LinearFilter : NearestFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    base.set(kind, t);
  }
  return t;
}

/**
 * The voxel textures are 64 px tiles drawn with hard texels (the isometric look at Eco and Light). Seen from arm's length in the walkthrough each texel is a block of a dozen screen
 * pixels, which reads as rough and pixelated: while somebody walks (`on`) every one of them is magnified smoothly (bilinear) instead. Takes effect on the clones in use and on the new ones.
 */
export function smoothVoxelTextures(on: boolean): void {
  if (smooth === on) return;
  smooth = on;
  const mag = on ? LinearFilter : NearestFilter;
  for (const t of [...base.values(), ...live]) {
    t.magFilter = mag;
    t.needsUpdate = true; // the sampler is set when the texture is uploaded
  }
}

/**
 * A texture that tiles `kind` over a surface of wMetres x hMetres, starting at (offX, offY) metres. Caller disposes.
 * It is a clone of the one shared base texture of the kind, so disposing it frees only its own GPU copy and nothing piles up
 * however often a surface changes material.
 */
export function tiledTexture(
  kind: TexKind,
  wMetres: number,
  hMetres: number,
  offX = 0,
  offY = 0,
): Texture {
  const t = baseTexture(kind).clone();
  const m = tileM(kind);
  t.needsUpdate = true;
  t.repeat.set(wMetres / m, hMetres / m);
  t.offset.set(offX / m, offY / m);
  live.add(t);
  t.addEventListener('dispose', () => live.delete(t));
  return t;
}

const swatches = new Map<TexKind, string>();
/** The material's grey texture as a data URL for a swatch (multiply it with the tint in CSS). Browser only. */
export function swatchUrl(kind: TexKind): string {
  let u = swatches.get(kind);
  if (!u) {
    u = canvasOf(kind).toDataURL();
    swatches.set(kind, u);
  }
  return u;
}

let glow: CanvasTexture | undefined;
/** Soft radial falloff used for the light pools on the floor. */
export function glowTexture() {
  if (!glow) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = context2d(c);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glow = new CanvasTexture(c);
    glow.colorSpace = SRGBColorSpace;
  }
  return glow;
}

let mottle: CanvasTexture | undefined;
/** Large soft grey blobs (white = patch) for lawn variation; tiles every `tileM` metres. Use as an alphaMap. Caller disposes. */
export function mottleTexture(wMetres: number, hMetres: number, tileM = 20): Texture {
  if (!mottle) {
    const S = 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = context2d(c);
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    const r = rngOf(7);
    for (let i = 0; i < 26; i++) {
      const x = r() * S,
        y = r() * S,
        rad = 22 + r() * 40,
        v = 90 + r() * 165;
      // draw wrapped so the tile is seamless
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
          grad.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},0.8)`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grad;
          g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
        }
    }
    mottle = new CanvasTexture(c);
    mottle.wrapS = mottle.wrapT = RepeatWrapping;
  }
  const t = mottle.clone();
  t.needsUpdate = true;
  t.repeat.set(wMetres / tileM, hMetres / tileM);
  return t;
}
