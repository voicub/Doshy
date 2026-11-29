'use client';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor, styleOf } from '@/features/plans/domain/openings.utils';
import type { Opening } from '@/features/plans/domain/plan.model';
import SillTrim from './sill-trim';
import { useKnobs } from '@/core/lib/quality.store';
import { BAR, Bar, FRAME, Leaf, STONE, WINDOW_OPEN, useGlass, type Ref } from './opening-parts';
import { TWO_LEAF_MIN } from '@/features/scene3d/presentation/opening-cues';

export function Window({
  o,
  cutaway,
  glow,
  thick,
  amount,
  known,
  sw,
}: {
  o: Opening;
  cutaway: boolean;
  glow: Ref;
  thick: number;
  amount: Ref;
  known: boolean;
  sw: { h: -1 | 1; n: -1 | 1 };
}) {
  const FD = thick + 0.02; // frame depth, slightly proud of the wall
  const w = o.width;
  const sill = o.sill;
  const full = sill + o.height;
  const top = cutaway ? Math.min(full, WALL_CUT_H) : full;
  const h = top - sill;
  const cy = sill + h / 2;
  const glass = useGlass(o.tint, glow);
  const detailed = useKnobs().detail >= 1;
  const dark = frameColor(o); // jambs, sill and head; one chosen colour paints the sashes too
  const sash = o.color ?? FRAME;
  if (h <= BAR) return null; // entirely above the cut-away height
  const clipped = top < full;
  const inner = w - BAR * 2;
  const sashH = h - BAR * (clipped ? 1 : 2);
  const two = styleOf(o) === 'twin' || w > TWO_LEAF_MIN;
  const leaf = (x: number, hinge: 1 | -1, width: number) => (
    <Leaf
      x={x}
      hinge={hinge}
      width={width}
      y0={sill + BAR}
      height={sashH}
      max={WINDOW_OPEN}
      amount={amount}
      known={known}
      inward={sw.n}
      material={glass}
      frame={sash}
    />
  );
  return (
    <group>
      <Bar p={[-w / 2 + BAR / 2, cy, 0]} s={[BAR, h, FD]} color={dark} />
      <Bar p={[w / 2 - BAR / 2, cy, 0]} s={[BAR, h, FD]} color={dark} />
      <Bar p={[0, sill + BAR / 2, 0]} s={[w, BAR, FD]} color={dark} />
      {!clipped && <Bar p={[0, full - BAR / 2, 0]} s={[w, BAR, FD]} color={dark} />}
      {two ? (
        <>
          {leaf(-w / 2 + BAR, -1, inner / 2)}
          {leaf(w / 2 - BAR, 1, inner / 2)}
        </>
      ) : (
        leaf(sw.h * (w / 2 - BAR), sw.h, inner)
      )}
      {/* outer stone sill + inner sill */}
      {detailed ? (
        <SillTrim w={w} sill={sill} thick={thick} inner={FRAME} />
      ) : (
        <>
          <Bar p={[0, sill - 0.025, thick / 2 + 0.03]} s={[w + 0.1, 0.05, 0.12]} color={STONE} />
          <Bar p={[0, sill - 0.015, -thick / 2 - 0.03]} s={[w + 0.06, 0.03, 0.1]} color={FRAME} />
        </>
      )}
    </group>
  );
}
