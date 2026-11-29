'use client';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, type Group } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor } from '@/features/plans/domain/openings.utils';
import { BAR, Bar, useGlass, type StyleProps } from './opening-parts';
import { Frame, Metal } from '@/features/scene3d/presentation/door-parts';

export function GarageSectional(p: StyleProps) {
  const { o, glow, known, amount, cutaway } = p;
  const F = frameColor(o);
  const glass = useGlass(o.tint, glow);
  const refs = useRef<(Group | null)[]>([]);
  const w = o.width;
  const pw = w - BAR * 2;
  const n = Math.max(3, Math.round(o.height / 0.5));
  const pitch = (o.height - BAR) / n;
  const sh = pitch - 0.012;
  const closed = (i: number) => o.sill + i * pitch + pitch / 2;
  const topY = closed(n - 1);
  const panes = Math.floor(w / 0.65);
  useFrame(() => {
    const a = known ? amount.current : 0;
    for (let i = 0; i < n; i++) {
      const g = refs.current[i];
      if (!g) continue;
      // stacked under the head, spaced 0.045; the top section stays put
      const y = MathUtils.lerp(closed(i), topY - (n - 1 - i) * 0.045, a);
      if (g.position.y !== y) g.position.y = y;
      const vis = !(cutaway && y - sh / 2 >= WALL_CUT_H);
      if (g.visible !== vis) g.visible = vis;
    }
  });
  return (
    <group>
      <Frame p={p} color={F} threshold={false} />
      {Array.from({ length: n }, (_, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} position={[0, closed(i), 0]}>
          <mesh castShadow>
            <boxGeometry args={[pw, sh, 0.04]} />
            <meshStandardMaterial color={o.color ?? '#c8c3b8'} roughness={0.55} />
          </mesh>
          <Bar p={[0, -sh / 2 + 0.01, 0]} s={[pw, 0.02, 0.046]} color="#4d5158" />
          {i === n - 2 &&
            Array.from({ length: panes }, (_, k) => {
              const x = (k - (panes - 1) / 2) * 0.65;
              return [1, -1].map((side) => (
                <mesh
                  key={`${k}${side}`}
                  position={[x, 0, side * 0.0215]}
                  rotation={[0, side === 1 ? 0 : Math.PI, 0]}
                  material={glass}
                >
                  <planeGeometry args={[0.45, sh * 0.55]} />
                </mesh>
              ));
            })}
          {i === 0 &&
            [1, -1].map((side) => (
              <group key={side}>
                <Metal p={[0, 0, side * 0.0225]} s={[0.09, 0.09, 0.005]} color="#2c2f34" />
                <Metal p={[0, 0, side * 0.035]} s={[0.18, 0.025, 0.025]} color="#2c2f34" />
              </group>
            ))}
        </group>
      ))}
    </group>
  );
}

export const MAX_SLATS = 20;

export function GarageRoller(p: StyleProps) {
  const { o, inward, known, amount, cutaway } = p;
  const F = frameColor(o);
  const w = o.width;
  const ch = o.height - BAR; // curtain height
  const top = o.sill + ch; // curtain anchored under the head
  const slats = Math.min(MAX_SLATS, Math.floor(ch / 0.12));
  const curtain = useRef<Group>(null);
  const bar = useRef<Group>(null);
  useFrame(() => {
    const s = known ? 1 - 0.96 * amount.current : 1;
    if (curtain.current && curtain.current.scale.y !== s) curtain.current.scale.y = s;
    if (bar.current) bar.current.position.y = top - ch * s;
  });
  return (
    <group>
      <Frame p={p} color={F} threshold={false} />
      {!cutaway && (
        <>
          <Bar
            p={[0, o.sill + o.height + 0.11, inward * 0.09]}
            s={[w + 0.04, 0.22, 0.2]}
            color={F}
          />
          <group ref={curtain} position={[0, top, 0]}>
            <Bar p={[0, -ch / 2, 0]} s={[w - BAR * 2, ch, 0.03]} color={o.color ?? '#b8bdc4'} />
            {Array.from({ length: slats }, (_, i) => (
              <Bar
                key={i}
                p={[0, -0.06 - i * 0.12, 0]}
                s={[w - BAR * 2, 0.012, 0.04]}
                color="#7d838b"
              />
            ))}
          </group>
          <group ref={bar} position={[0, o.sill, 0]}>
            <Bar p={[0, 0.025, 0]} s={[w, 0.05, 0.05]} color="#4a4f57" />
          </group>
        </>
      )}
    </group>
  );
}
