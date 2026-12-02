// A 2D affine transform (rotation, scale, skew, move) shared by the DXF and SVG readers. Pure.
import type { Pt } from '@/features/plans/domain/plan.model';

/** x' = a x + c y + e, y' = b x + d y + f */
export type Mat = { a: number; b: number; c: number; d: number; e: number; f: number };

export const ID: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** `p` applied after `q`. */
export const mul = (p: Mat, q: Mat): Mat => ({
  a: p.a * q.a + p.c * q.b,
  b: p.b * q.a + p.d * q.b,
  c: p.a * q.c + p.c * q.d,
  d: p.b * q.c + p.d * q.d,
  e: p.a * q.e + p.c * q.f + p.e,
  f: p.b * q.e + p.d * q.f + p.f,
});
export const at = (m: Mat, p: Pt): Pt => ({
  x: m.a * p.x + m.c * p.y + m.e,
  y: m.b * p.x + m.d * p.y + m.f,
});
