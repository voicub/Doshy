'use client';
import { frameColor } from '@/features/plans/domain/openings.utils';
import { BAR, Bar, Slide, useGlass, type StyleProps } from './opening-parts';
import { Frame, GlassPanel, Metal } from '@/features/scene3d/presentation/door-parts';

export function SlidingGlass(p: StyleProps) {
  const { o, glow, sw, amount, known } = p;
  const F = frameColor(o);
  const glass = useGlass(o.tint, glow);
  const w = o.width;
  const pw = (w - BAR * 2) / 2 + 0.04;
  const edge = w / 2 - BAR - pw / 2; // panel centre when flush against a jamb
  const y0 = o.sill + 0.04;
  const ph = o.height - BAR - 0.04;
  return (
    <group>
      <Frame p={p} color={F} />
      {!p.cutaway && (
        <>
          {/* fixed panel on the hinge side, moving panel in a second track so they can overlap */}
          <group position={[sw.h * edge, 0, -0.03]}>
            <GlassPanel cx={0} width={pw} y0={y0} height={ph} color={F} glass={glass} />
          </group>
          <Slide
            x={-sw.h * edge}
            z={0.03}
            travel={sw.h * (w - BAR * 2 - pw)}
            amount={amount}
            known={known}
          >
            <GlassPanel cx={0} width={pw} y0={y0} height={ph} color={F} glass={glass} />
            {[1, -1].map((side) => (
              <Metal
                key={side}
                p={[sw.h * (pw / 2 - 0.03), o.sill + 1.0, side * 0.035]}
                s={[0.025, 0.3, 0.025]}
              />
            ))}
          </Slide>
        </>
      )}
    </group>
  );
}

export function Pocket(p: StyleProps) {
  const { o, thick, inward, sw, amount, known, cutaway } = p;
  const F = frameColor(o);
  const w = o.width;
  const lw = w + 0.1;
  const lh = o.height - 0.02;
  const full = o.sill + o.height;
  const rail = '#4a3626';
  const steel = '#2c2f34';
  const rz = inward * 0.026;
  const dy = lh - 0.4;
  const brace = Math.atan2(dy, lw - 0.2);
  return (
    <group>
      <Frame p={p} color={F} trim={BAR * 0.6} head={false} threshold={false} />
      {!cutaway && (
        <>
          <Bar
            p={[sw.h * (lw / 2 + 0.05), full + 0.08, inward * (thick / 2 + 0.035)]}
            s={[2 * w + 0.3, 0.03, 0.03]}
            color={steel}
          />
          <Slide z={inward * (thick / 2 + 0.035)} travel={sw.h * lw} amount={amount} known={known}>
            <mesh position={[0, o.sill + lh / 2, 0]} castShadow>
              <boxGeometry args={[lw, lh, 0.04]} />
              <meshStandardMaterial color={F} roughness={0.75} />
            </mesh>
            {[0.2, lh - 0.2].map((y) => (
              <Bar key={y} p={[0, o.sill + y, rz]} s={[lw - 0.06, 0.12, 0.012]} color={rail} />
            ))}
            <mesh position={[0, o.sill + lh / 2, rz]} rotation={[0, 0, brace]}>
              <boxGeometry args={[Math.hypot(dy, lw - 0.2), 0.09, 0.012]} />
              <meshStandardMaterial color={rail} roughness={0.8} />
            </mesh>
            <Metal p={[-lw / 2 + 0.2, full + 0.035, 0]} s={[0.06, 0.1, 0.05]} color={steel} />
            <Metal p={[lw / 2 - 0.2, full + 0.035, 0]} s={[0.06, 0.1, 0.05]} color={steel} />
            <Metal
              p={[sw.h * (lw / 2 - 0.12), o.sill + 1.0, inward * 0.04]}
              s={[0.025, 0.25, 0.03]}
              color={steel}
            />
          </Slide>
        </>
      )}
    </group>
  );
}

/** Door handle shown only while a linked sensor says closed: the leaves part when open. */
