// The SVG `transform` attribute (translate, scale, rotate, matrix, skewX, skewY lists) as one matrix. Pure; a malformed part is skipped, never thrown.
import { ID, mul, type Mat } from '@/features/floor-import/domain/affine.utils';

const MAX_TRANSFORM_CHARS = 2000;

export function parseTransform(s: string | undefined): Mat {
  if (!s || s.length > MAX_TRANSFORM_CHARS) return ID;
  let m = ID;
  for (const [, name, body] of s.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const v = body
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (v.some((n) => !Number.isFinite(n)) || !v.length) continue;
    const rad = (v[0] * Math.PI) / 180;
    let op: Mat | null = null;
    if (name === 'translate') op = { ...ID, e: v[0], f: v[1] ?? 0 };
    else if (name === 'scale') op = { ...ID, a: v[0], d: v[1] ?? v[0] };
    else if (name === 'matrix' && v.length === 6)
      op = { a: v[0], b: v[1], c: v[2], d: v[3], e: v[4], f: v[5] };
    else if (name === 'skewX') op = { ...ID, c: Math.tan(rad) };
    else if (name === 'skewY') op = { ...ID, b: Math.tan(rad) };
    else if (name === 'rotate') {
      const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
      op = {
        a: cos,
        b: sin,
        c: -sin,
        d: cos,
        e: cx - cos * cx + sin * cy,
        f: cy - sin * cx - cos * cy,
      };
    }
    if (op) m = mul(m, op);
  }
  return m;
}
