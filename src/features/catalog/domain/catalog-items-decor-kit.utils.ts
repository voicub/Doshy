import type { Category, Def, Part } from '@/features/catalog/domain/catalog.utils';
import { bounds } from '@/features/catalog/domain/part-kit.utils';
import {
  b,
  bowlProfile,
  CERAMIC,
  CHROME,
  cy,
  FAB,
  LEATHER,
  MATT,
  PLASTIC,
  sp,
  STEEL,
  turned,
  vaseProfile,
  WOOD,
  type Opt,
} from '@/features/catalog/domain/parts-kit.utils';

// Shared pieces of the standalone decor library (catalog-items-decor-*.utils.ts): the Def builder, a palette and the part recipes several files reuse.
export {
  b,
  bowlProfile,
  CERAMIC,
  CHROME,
  cy,
  FAB,
  LEATHER,
  MATT,
  PLASTIC,
  sp,
  STEEL,
  turned,
  vaseProfile,
  WOOD,
};
export type { Opt };

const up = (v: number) => Math.ceil(v * 100 - 1e-6) / 100;

/**
 * Builds a library Def from authored parts: the footprint and height are measured from the silhouette (detail parts left out, like the bounds test) and
 * the parts are re-centred on it, so an item can be drawn from any origin. Everything here rests on a surface, hence `perch`.
 */
export function item(
  cat: Category,
  label: string,
  tags: string,
  parts: Part[],
  extra: Partial<Def> = {},
): Def {
  const o = bounds(parts.filter((p) => !p.detail));
  const cx = (o.x0 + o.x1) / 2;
  const cz = (o.z0 + o.z1) / 2;
  return {
    label,
    brand: 'Generic',
    cat,
    w: up(o.x1 - o.x0),
    d: up(o.z1 - o.z0),
    h: up(o.y1),
    parts: parts.map((p) => ({ ...p, p: [p.p[0] - cx, p.p[1], p.p[2] - cz] })),
    perch: true,
    tags,
    ...extra,
  };
}

/** Offset (dx, dz) of a part group turned `ry` about y, as three.js turns it. */
export const turnXZ = (ry: number, dx: number, dz: number): [number, number] => [
  dx * Math.cos(ry) + dz * Math.sin(ry),
  -dx * Math.sin(ry) + dz * Math.cos(ry),
];

export const PAPER = '#efe9dc';
export const BLACK = '#1c1d20';
export const BRASS = '#b99a4e';
export const FLAME = '#ffb45a';
export const WAX = { tex: 'paint', rough: 0.7 } satisfies Opt;
/** Polished brass: metal tinted gold, a little rougher than chrome. */
export const BRASS_OPT = { tex: 'metal', metal: 1, rough: 0.28 } satisfies Opt;
/** Clear glass: see-through, no shadow. */
export const GLASS: Opt = { glass: true, rough: 0.05 };

/** A candle flame: a small glowing drop on a black wick, standing on the wax top `y`. */
export const flame = (x: number, y: number, z: number): Part[] => [
  sp(x, y + 0.018, z, 0.026, FLAME, { glow: true, twinkle: 2 }),
  cy(x, y + 0.004, z, 0.004, 0.012, BLACK, { tex: 'rubber', bevel: 0, detail: 2 }),
];

/** Round stem of a flower or leaf from (x, y0, z) to (x + dx, y0 + len, z + dz): a thin tilted rod (the tilt is small, so the box approximates it). */
export const stem = (
  x: number,
  y0: number,
  z: number,
  len: number,
  dx: number,
  dz: number,
  c = '#4d7d3d',
): Part =>
  cy(x + dx / 2, y0 + len / 2, z + dz / 2, 0.006, len, c, {
    tex: 'paint',
    r: [Math.atan2(dz, len), 0, -Math.atan2(dx, len)],
  });

/** A flower head: a petal sphere with a yellow eye, centred at (x, y, z). */
export const bloom = (x: number, y: number, z: number, dia: number, c: string): Part[] => [
  sp(x, y, z, dia, c, { ...FAB, bevel: 0 }),
  sp(x, y + dia * 0.08, z + dia * 0.3, dia * 0.3, '#f2c14e', { ...FAB, detail: 2 }),
];

/** A hollow bowl you can see into: the outer curve of `bowlProfile`, over the rim and back down the inside to a floor `floor` m above the base. */
export const bowlHollow = (
  r: number,
  h: number,
  wall = 0.006,
  floor = 0.012,
): [number, number][] => {
  const outer = bowlProfile(r, h);
  const inner = outer.map(([x, y]): [number, number] => [
    Math.max(0, x - wall),
    y + floor * (1 - y / h),
  ]);
  return [...outer, ...inner.reverse().slice(0, -1), [0, floor]];
};

/** A flat dish with a straight rim: radius `r`, rim height `h`, wall and floor thickness. The inside is open. */
export const dishProfile = (
  r: number,
  h: number,
  wall = 0.008,
  floor = 0.01,
): [number, number][] => [
  [0, 0],
  [r, 0],
  [r, h],
  [r - wall, h],
  [r - wall, floor],
  [0, floor],
];

/** Ellipsoid: a sphere stretched to (sx, sy, sz). */
export const ell = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c: string,
  o: Opt = {},
): Part => b(x, y, z, sx, sy, sz, c, { shape: 'sph', ...o });
