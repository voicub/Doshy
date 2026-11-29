'use client';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor } from '@/features/plans/domain/openings.utils';
import {
  AJAR,
  ArchRing,
  BAR,
  Bar,
  DOOR_OPEN,
  Leaf,
  Spandrels,
  WOOD,
  archRise,
  useGlass,
  type StyleProps,
} from './opening-parts';
import {
  Frame,
  GlassPanel,
  MeetingHandle,
  Metal,
  SolidLeaf,
} from '@/features/scene3d/presentation/door-parts';

export function Double(p: StyleProps) {
  const { o } = p;
  const F = frameColor(o);
  const leafW = (o.width - BAR * 2) / 2;
  return (
    <group>
      <Frame p={p} color={F} />
      {!p.cutaway &&
        ([-1, 1] as const).map((hinge) => (
          <SolidLeaf
            key={hinge}
            p={p}
            x={hinge * (o.width / 2 - BAR)}
            hinge={hinge}
            width={leafW}
            y0={o.sill}
            height={o.height - BAR}
            color={o.color ?? WOOD}
          />
        ))}
    </group>
  );
}

/** Framed glass pane centred on x = cx. */

export function French(p: StyleProps) {
  const { o, glow, amount, known, sw, cutaway } = p;
  const F = frameColor(o);
  const glass = useGlass(o.tint, glow);
  const leafW = (o.width - BAR * 2) / 2;
  return (
    <group>
      <Frame p={p} color={F} />
      {!cutaway && (
        <>
          {([-1, 1] as const).map((hinge) => (
            <Leaf
              key={hinge}
              x={hinge * (o.width / 2 - BAR)}
              hinge={hinge}
              width={leafW}
              y0={o.sill + 0.04}
              height={o.height - BAR - 0.04}
              max={DOOR_OPEN}
              rest={AJAR}
              amount={amount}
              known={known}
              inward={sw.n}
              material={glass}
              frame={F}
              muntins={[3, 5]}
            />
          ))}
          <MeetingHandle p={p} y={o.sill + 1.0} />
        </>
      )}
    </group>
  );
}

export function Arch(p: StyleProps) {
  const { o, thick, cutaway, wallTint } = p;
  const F = frameColor(o);
  const w = o.width;
  const rise = archRise(w, o.height);
  const spring = o.sill + o.height - rise;
  const top = cutaway ? Math.min(spring, WALL_CUT_H) : spring;
  const jw = BAR * 0.8;
  const FD = thick + 0.02;
  return (
    <group>
      {!cutaway && (
        <Spandrels kind="arch" w={w} h={o.height} y0={o.sill} thick={thick} tint={wallTint} />
      )}
      {!cutaway && (
        <ArchRing
          rx={w / 2}
          ry={rise}
          t={0.06}
          depth={thick + 0.03}
          color={F}
          position={[0, spring, 0]}
        />
      )}
      {top > o.sill &&
        [-1, 1].map((s) => (
          <Bar
            key={s}
            p={[s * (w / 2 - jw / 2), (o.sill + top) / 2, 0]}
            s={[jw, top - o.sill, FD]}
            color={F}
          />
        ))}
    </group>
  );
}

export function Sidelight(p: StyleProps) {
  const { o, glow, sw, cutaway } = p;
  const F = frameColor(o);
  const slit = useGlass(o.tint, glow);
  const frosted = useGlass(o.tint ?? 'frosted', glow);
  const w = o.width;
  const h = sw.h;
  const lw = Math.min(0.9, w - 0.35);
  const leafW = lw - BAR - 0.03;
  const leafH = o.height - BAR;
  const sideW = w - lw - BAR - 0.02;
  return (
    <group>
      <Frame p={p} color={F} />
      {!cutaway && (
        <>
          <SolidLeaf
            p={p}
            x={h * (w / 2 - BAR)}
            hinge={h}
            width={leafW}
            y0={o.sill}
            height={leafH}
            color={o.color ?? WOOD}
            handle={false}
          >
            {/* slit window near the top, a hair thicker than the leaf so both faces show glass */}
            <mesh position={[-h * (leafW / 2), o.sill + leafH - 0.5, 0]} material={slit}>
              <boxGeometry args={[Math.min(0.14, leafW * 0.3), 0.6, 0.046]} />
            </mesh>
            {[1, -1].map((side) => (
              <Metal
                key={side}
                p={[-h * (leafW - 0.08), o.sill + 1.0, side * 0.045]}
                s={[0.12, 0.025, 0.05]}
              />
            ))}
          </SolidLeaf>
          <Bar
            p={[h * (w / 2 - lw), o.sill + o.height / 2, 0]}
            s={[0.04, o.height - BAR, 0.05]}
            color={F}
          />
          <GlassPanel
            cx={(h * (BAR - lw - 0.02)) / 2}
            width={sideW}
            y0={o.sill + 0.04}
            height={o.height - BAR - 0.04}
            color={F}
            glass={frosted}
          />
        </>
      )}
    </group>
  );
}
