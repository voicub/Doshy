// The meshes of a rack door: its frame (four bars and a handle, ONE merged geometry) and its panel, and the materials, the perforation texture and the lock glyph that every rack
// shares (made once, on first use). Geometry is cached by the door's size; nothing here runs per frame.
import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  type Material,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { doorBoxes, doorPanel, type DoorLayout } from '@/features/racks/domain/rack-rig-door.utils';

/** One perforation tile, in metres: two hex rows. */
const TILE_W = 0.018;
const TILE_H = 0.0312;
const MAX_DOORS = 24;

export type DoorGeometry = { frame: BufferGeometry; panel: BufferGeometry };
const cache = new Map<string, DoorGeometry>();

/** The door's frame and panel in the door's own frame (hinge on x = 0, bottom on y = 0). The panel's UVs repeat the perforation tile at its real size. */
export function doorGeometry(
  l: Pick<DoorLayout, 'w' | 'h' | 'reach' | 'style' | 'face'>,
): DoorGeometry {
  const key = `${l.w.toFixed(3)}|${l.h.toFixed(3)}|${l.reach}|${l.style}|${l.face}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const boxes = doorBoxes(l).map((b) => new BoxGeometry(b.s[0], b.s[1], b.s[2]).translate(...b.p));
  const frame = mergeGeometries(boxes) ?? new BoxGeometry(0.01, 0.01, 0.01);
  for (const g of boxes) g.dispose();
  const pn = doorPanel(l);
  const panel =
    l.style === 'solid'
      ? new BoxGeometry(pn.s[0], pn.s[1], 0.008).translate(...pn.p)
      : new PlaneGeometry(pn.s[0], pn.s[1]).translate(...pn.p);
  if (l.style !== 'solid') {
    const uv = panel.getAttribute('uv');
    panel.setAttribute(
      'uv',
      new Float32BufferAttribute(
        Array.from(
          { length: uv.count * 2 },
          (_, k) => uv.array[k] * (k % 2 === 0 ? pn.s[0] / TILE_W : pn.s[1] / TILE_H),
        ),
        2,
      ),
    );
  }
  const made = { frame, panel };
  cache.set(key, made);
  if (cache.size > MAX_DOORS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.get(oldest)?.frame.dispose();
      cache.get(oldest)?.panel.dispose();
      cache.delete(oldest);
    }
  }
  return made;
}

let perforation: Texture | null = null;
/**
 * The hex perforation, made once and shared: dark metal with transparent round holes (the holes are black where a material ignores alpha, so the same texture reads as
 * a mesh on an opaque panel). Null where there is no document (tests, server rendering).
 */
export function perforationTexture(): Texture | null {
  if (perforation) return perforation;
  if (typeof document === 'undefined') return null;
  const px = 36;
  const py = Math.round((px * TILE_H) / TILE_W);
  const c = document.createElement('canvas');
  c.width = px;
  c.height = py;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#2b2e34';
  g.fillRect(0, 0, px, py);
  g.globalCompositeOperation = 'destination-out';
  for (const [cx, cy] of [
    [9, py / 4],
    [27, py / 4],
    [0, (3 * py) / 4],
    [18, (3 * py) / 4],
    [36, (3 * py) / 4],
  ]) {
    g.beginPath();
    g.arc(cx, cy, 6, 0, Math.PI * 2);
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  perforation = t;
  return t;
}

let lock: Texture | null = null;
/** A small grey padlock, drawn once: shown on a door whose contact sensor is unavailable. */
export function lockTexture(): Texture | null {
  if (lock) return lock;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  g.strokeStyle = g.fillStyle = '#9aa0aa';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(32, 25, 12, Math.PI, 0);
  g.stroke();
  g.fillRect(15, 28, 34, 26);
  g.fillStyle = '#25272b';
  g.fillRect(29, 36, 6, 10);
  lock = new CanvasTexture(c);
  lock.colorSpace = SRGBColorSpace;
  return lock;
}

const mats = new Map<string, Material>();
const once = (key: string, make: () => Material): Material => {
  const hit = mats.get(key);
  if (hit) return hit;
  const m = make();
  mats.set(key, m);
  return m;
};

export const frameMaterial = (): Material =>
  once(
    'frame',
    () => new MeshStandardMaterial({ color: '#1d1f23', roughness: 0.5, metalness: 0.55 }),
  );

/** The panel's material: a mesh door is see-through where perforated at Balanced and up and opaque below it; glass is a tinted see-through pane; solid is opaque painted steel. */
export function panelMaterial(style: DoorLayout['style'], seeThrough: boolean): Material {
  if (style === 'glass')
    return once(
      'glass',
      () =>
        new MeshStandardMaterial({
          color: '#a9c7d6',
          roughness: 0.05,
          metalness: 0.15,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          side: DoubleSide,
          envMapIntensity: 2.2,
        }),
    );
  if (style === 'solid')
    return once(
      'solid',
      () => new MeshStandardMaterial({ color: '#25282d', roughness: 0.55, metalness: 0.4 }),
    );
  return once(
    seeThrough ? 'mesh-alpha' : 'mesh-opaque',
    () =>
      new MeshStandardMaterial({
        map: perforationTexture(),
        roughness: 0.6,
        metalness: 0.5,
        side: DoubleSide,
        transparent: seeThrough,
        depthWrite: !seeThrough,
        alphaTest: seeThrough ? 0.02 : 0,
      }),
  );
}

export const lockMaterial = (): Material =>
  once(
    'lock',
    () =>
      new MeshBasicMaterial({
        map: lockTexture(),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
  );
