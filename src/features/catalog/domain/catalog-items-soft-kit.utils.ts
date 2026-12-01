// Shared helpers of the soft furnishings library (pillows, bedding, throws, towels, toys): colour shading, tilting a pillow against a backrest and building a Def whose size comes from its parts.
import type { Category, Def, Part } from './catalog.utils';
import { bounds } from './part-kit.utils';

/** Lighten (f > 0) or darken (f < 0) a #rrggbb colour by mixing towards white or black. */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)),
  );
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Shift every part up or down so the lowest non-detail part rests on y = 0. */
export function ground(parts: Part[]): Part[] {
  const y0 = bounds(parts.filter((p) => !p.detail)).y0;
  return parts.map((p) => ({ ...p, p: [p.p[0], p.p[1] - y0, p.p[2]] }));
}

/**
 * Tilt a pillow built standing up (front = +z) back by `a` radians about its base so it leans on a backrest, then stand it on y = 0.
 * Valid for parts turned about one axis only (every part here is), because Euler XYZ then just adds `a` to the x angle.
 */
export function lean(parts: Part[], a: number): Part[] {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return ground(
    parts.map((p) => {
      const [rx, ry, rz] = p.r ?? [0, 0, 0];
      return {
        ...p,
        p: [p.p[0], p.p[1] * c - p.p[2] * s, p.p[1] * s + p.p[2] * c],
        r: [rx + a, ry, rz],
      };
    }),
  );
}

/** A library Def: w, d, h are the bounds of the silhouette parts (details excluded), rounded up to the centimetre. */
export function mk(
  label: string,
  cat: Category,
  parts: Part[],
  tags: string,
  perch: boolean = true,
): Def {
  const o = bounds(parts.filter((p) => !p.detail));
  const up = (v: number) => Math.ceil(v * 100 - 1e-6) / 100;
  return {
    label,
    brand: 'Generic',
    cat,
    w: up(Math.max(-o.x0, o.x1) * 2),
    d: up(Math.max(-o.z0, o.z1) * 2),
    h: up(o.y1),
    parts,
    tags,
    ...(perch ? { perch: true as const } : {}),
  };
}

/** Add `pairs` of [id suffix, Def] to a record under the `it_` prefix. */
export const defs = (list: [string, Def][]): Record<string, Def> =>
  Object.fromEntries(list.map(([id, d]) => [`it_${id}`, d]));
