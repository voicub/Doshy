// The geometry of a rack's LED strip: every strip box merged into ONE geometry, and the halo (a thin soft ribbon along each box, vertex alpha 1 on the strip fading to 0 at
// its edge: no texture, no light). Plain boxes and a flat colour per rack are all it takes; the colour is set on the material when the light changes, never per frame.
import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StripBox } from '@/features/racks/domain/rack-light.utils';

/** Half width of the halo ribbon beside a strip (m). */
const HALO = 0.05;

/** The strip boxes as one geometry (null when there are none). Caller owns it. */
export function stripGeometry(boxes: readonly StripBox[]): BufferGeometry | null {
  if (!boxes.length) return null;
  const parts = boxes.map((b) =>
    new BoxGeometry(b.s[0], b.s[1], b.s[2]).translate(b.c[0], b.c[1], b.c[2]),
  );
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** One ribbon per box in the plane of its strip, across the thin side, as one geometry with an RGBA vertex colour (alpha 1 on the strip, 0 at the edge). Caller owns it. */
export function haloGeometry(boxes: readonly StripBox[]): BufferGeometry | null {
  if (!boxes.length) return null;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (const { c, s } of boxes) {
    const tall = s[1] >= s[0];
    const base = pos.length / 3;
    // three columns across (edge, strip, edge), two rows along the strip
    for (const along of [-1, 1]) {
      for (const across of [-1, 0, 1]) {
        const x = tall ? c[0] + across * HALO : c[0] + along * (s[0] / 2);
        const y = tall ? c[1] + along * (s[1] / 2) : c[1] + across * HALO;
        pos.push(x, y, c[2]);
        col.push(1, 1, 1, across === 0 ? 1 : 0);
      }
    }
    idx.push(base, base + 1, base + 3, base + 1, base + 4, base + 3);
    idx.push(base + 1, base + 2, base + 4, base + 2, base + 5, base + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
