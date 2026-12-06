// The corridor's wall trim as plain boxes in the corridor's frame (x along the flat's wall, z out of it, y up from its floor): skirting, the sage band below the picture rail, the rail,
// and the paint above them on the flat's own wall. Pure; src/features/scene3d/presentation/building-hallway.tsx draws the boxes. The trim stops at the stairwell doorway and never rises
// above the wall it is on (cut-away lowers the walls).
import { endWallPieces, type Hallway } from '@/features/plans/domain/hallway.utils';

/** Height of the sage band: its top, under the picture rail. */
export const DADO_H = 1.05;
const SKIRT_H = 0.1;
const RAIL_H = 0.03;
/** Thickness of a trim plate. */
const PLATE = 0.012;

/** One box, centred: the same fields as BoxSpec (src/features/scene3d/presentation/box-instances.tsx). */
export type TrimBox = { x: number; y: number; z: number; sx: number; sy: number; sz: number };
export type HallTrim = { skirt: TrimBox[]; dado: TrimBox[]; rail: TrimBox[]; upper: TrimBox[] };

/** The trim of a corridor whose walls are `wallH` tall (the full wall, or the cut-away height). */
export function hallTrim(h: Hallway, wallH: number): HallTrim {
  const out: HallTrim = { skirt: [], dado: [], rail: [], upper: [] };
  const dadoTop = Math.min(DADO_H, wallH);
  /** The skirting, band and rail of one stretch of wall, centred at (x, z), `sx` by `sz` in plan. */
  const band = (x: number, z: number, sx: number, sz: number) => {
    const at = { x, z, sx, sz };
    out.skirt.push({ ...at, y: SKIRT_H / 2, sy: SKIRT_H, sx: sx + 0.01, sz: sz + 0.01 });
    out.dado.push({ ...at, y: (SKIRT_H + dadoTop) / 2, sy: dadoTop - SKIRT_H });
    if (wallH >= DADO_H + RAIL_H)
      // a rail has to fit under the wall's top
      out.rail.push({ ...at, y: DADO_H + RAIL_H / 2, sy: RAIL_H, sx: sx + 0.016, sz: sz + 0.016 });
  };
  const zf = h.face + h.depth;
  const cx = (h.x0 + h.x1) / 2;
  band(cx, zf - PLATE / 2, h.x1 - h.x0, PLATE); // far wall
  for (const s of [1, -1] as const) {
    const xe = s === 1 ? h.x1 : h.x0;
    for (const p of endWallPieces(h, s, wallH))
      if (p.y0 === 0) band(xe - (s * PLATE) / 2, (p.z0 + p.z1) / 2, PLATE, p.z1 - p.z0); // end walls: not across the doorway
  }
  const above = wallH - DADO_H - 0.03;
  for (const [a, b] of h.spans) {
    band((a + b) / 2, h.face + PLATE / 2, b - a, PLATE); // the flat's wall, between its openings
    if (above > 0.01)
      out.upper.push({
        x: (a + b) / 2,
        y: DADO_H + 0.03 + above / 2,
        z: h.face + PLATE / 2,
        sx: b - a,
        sy: above,
        sz: PLATE,
      });
  }
  return out;
}
