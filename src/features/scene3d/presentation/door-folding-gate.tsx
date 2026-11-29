'use client';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshPhysicalMaterial } from 'three';
import { frameColor } from '@/features/plans/domain/openings.utils';
import { AJAR, BAR, Bar, DOOR_OPEN, useGlass, type StyleProps } from './opening-parts';
import { Frame, GOLD, GlassPanel, Metal } from '@/features/scene3d/presentation/door-parts';

export const FOLD_MAX = (75 * Math.PI) / 180;

/** One bi-fold panel; the next panel hangs from its far end, so the chain zig-zags into the room. */

export function FoldPanel({
  p,
  i,
  pw,
  color,
  glass,
}: {
  p: StyleProps;
  i: number;
  pw: number;
  color: string;
  glass: MeshPhysicalMaterial;
}) {
  const { o, sw, amount, known } = p;
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const phi = known ? amount.current * FOLD_MAX : 0;
    const r = (i === 0 ? 1 : i % 2 ? -2 : 2) * sw.h * sw.n * phi;
    if (g.rotation.y !== r) g.rotation.y = r;
  });
  const d = -sw.h; // panels extend away from the hinge jamb
  const y0 = o.sill + 0.04;
  const ph = o.height - BAR - 0.04;
  return (
    <group ref={ref} position={[i === 0 ? sw.h * (o.width / 2 - BAR) : d * pw, 0, 0]}>
      <GlassPanel
        cx={d * (pw / 2)}
        width={pw - 0.005}
        y0={y0}
        height={ph}
        color={color}
        glass={glass}
      />
      {i === 3 &&
        [1, -1].map((side) => (
          <Metal
            key={side}
            p={[d * (pw - 0.07), o.sill + 1.0, side * 0.035]}
            s={[0.025, 0.3, 0.025]}
          />
        ))}
      {i < 3 && <FoldPanel p={p} i={i + 1} pw={pw} color={color} glass={glass} />}
    </group>
  );
}

export function Folding(p: StyleProps) {
  const { o, glow, cutaway } = p;
  const F = frameColor(o);
  const glass = useGlass(o.tint, glow);
  return (
    <group>
      <Frame p={p} color={F} />
      {!cutaway && <FoldPanel p={p} i={0} pw={(o.width - BAR * 2) / 4} color={F} glass={glass} />}
    </group>
  );
}

export const PICKET_STEP = 0.11;

/** A garden gate: two posts and one hinged leaf of rails and pickets with gaps between them. In cutaway only the posts remain. */

export function Gate(p: StyleProps & { color: string }) {
  const { o, cutaway, amount, known, sw, color } = p;
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const r = sw.h * sw.n * (known ? amount.current * DOOR_OPEN : AJAR);
    if (g.rotation.y !== r) g.rotation.y = r;
  });
  const post = 0.08;
  const leafW = o.width - post * 2;
  const y0 = o.sill + 0.05;
  const h = o.height - 0.05;
  const n = Math.max(2, Math.round(leafW / PICKET_STEP));
  const step = (leafW - 0.04) / (n - 1);
  return (
    <group>
      <Frame p={p} color={color} trim={post} head={false} threshold={false} />
      {!cutaway && (
        <group ref={ref} position={[sw.h * (o.width / 2 - post), 0, 0]}>
          {Array.from({ length: n }, (_, i) => (
            <Bar
              key={i}
              p={[-sw.h * (0.02 + i * step), y0 + h / 2, 0]}
              s={[0.04, h, 0.02]}
              color={color}
            />
          ))}
          {[0.2, 0.8].map((k) => (
            <Bar
              key={k}
              p={[-sw.h * (leafW / 2), y0 + h * k, 0.025]}
              s={[leafW, 0.05, 0.025]}
              color={color}
            />
          ))}
          <Metal
            p={[-sw.h * (leafW - 0.06), y0 + h * 0.5, 0.05]}
            s={[0.04, 0.1, 0.03]}
            color={GOLD}
          />
        </group>
      )}
    </group>
  );
}
