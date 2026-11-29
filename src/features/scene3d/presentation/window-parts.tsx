'use client';
import type { MeshPhysicalMaterial } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor } from '@/features/plans/domain/openings.utils';
import type { Opening } from '@/features/plans/domain/plan.model';
import { BAR, Bar, FRAME, STONE, useGlass, type StyleProps } from './opening-parts';

export const STEEL = '#b8bcc2';

/** Visible extent of the opening: in a cut-away view everything above WALL_CUT_H is dropped. */

export function dims(o: Opening, cutaway: boolean) {
  const full = o.sill + o.height;
  const top = cutaway ? Math.min(full, WALL_CUT_H) : full;
  return { w: o.width, sill: o.sill, full, top, h: top - o.sill, clipped: top < full };
}

/** Outer stone sill and inner sill, as under the legacy Window. */

export function Sills({ w, sill, thick }: { w: number; sill: number; thick: number }) {
  return (
    <>
      <Bar p={[0, sill - 0.025, thick / 2 + 0.03]} s={[w + 0.1, 0.05, 0.12]} color={STONE} />
      <Bar p={[0, sill - 0.015, -thick / 2 - 0.03]} s={[w + 0.06, 0.03, 0.1]} color={FRAME} />
    </>
  );
}

/** Jambs, sill bar and head bar like the legacy Window. `across` off leaves just the jambs (bay). */

export function WinFrame({
  p,
  color,
  bw = BAR,
  stone = true,
  across = true,
}: {
  p: StyleProps;
  color: string;
  bw?: number;
  stone?: boolean;
  across?: boolean;
}) {
  const { w, sill, full, h, clipped } = dims(p.o, p.cutaway);
  const FD = p.thick + 0.02;
  return (
    <>
      <Bar p={[-w / 2 + bw / 2, sill + h / 2, 0]} s={[bw, h, FD]} color={color} />
      <Bar p={[w / 2 - bw / 2, sill + h / 2, 0]} s={[bw, h, FD]} color={color} />
      {across && <Bar p={[0, sill + bw / 2, 0]} s={[w, bw, FD]} color={color} />}
      {across && !clipped && <Bar p={[0, full - bw / 2, 0]} s={[w, bw, FD]} color={color} />}
      {stone && <Sills w={w} sill={sill} thick={p.thick} />}
    </>
  );
}

/** A glass plane with a thin frame ring around it, centred at (x, y). `clipped` drops the top bar. */

export function Pane({
  w,
  h,
  x = 0,
  y,
  glass,
  color,
  clipped = false,
  t = 0.03,
  d = 0.04,
}: {
  w: number;
  h: number;
  x?: number;
  y: number;
  glass: MeshPhysicalMaterial;
  color: string;
  clipped?: boolean;
  t?: number;
  d?: number;
}) {
  return (
    <group position={[x, y, 0]}>
      <mesh material={glass}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <Bar p={[0, -h / 2 + t / 2, 0]} s={[w, t, d]} color={color} />
      {!clipped && <Bar p={[0, h / 2 - t / 2, 0]} s={[w, t, d]} color={color} />}
      <Bar p={[-w / 2 + t / 2, 0, 0]} s={[t, h, d]} color={color} />
      <Bar p={[w / 2 - t / 2, 0, 0]} s={[t, h, d]} color={color} />
    </group>
  );
}

export const Handle = ({
  p,
  s = [0.02, 0.12, 0.025],
}: {
  p: [number, number, number];
  s?: [number, number, number];
}) => <Bar p={p} s={s} color={STEEL} />;

export function Picture({ p, high }: { p: StyleProps; high?: boolean }) {
  const glass = useGlass(p.o.tint, p.glow);
  const { w, sill, h, clipped } = dims(p.o, p.cutaway);
  if (h <= BAR) return null;
  const F = frameColor(p.o);
  const bw = high ? 0.03 : BAR;
  const gh = h - bw * (clipped ? 1 : 2);
  return (
    <group>
      <WinFrame p={p} color={F} bw={bw} stone={!high} />
      <Pane
        w={w - bw * 2}
        h={gh}
        y={sill + bw + gh / 2}
        glass={glass}
        color={F}
        clipped={clipped}
      />
    </group>
  );
}
