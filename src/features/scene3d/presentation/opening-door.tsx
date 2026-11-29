'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshPhysicalMaterial, type Group } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor } from '@/features/plans/domain/openings.utils';
import type { Opening } from '@/features/plans/domain/plan.model';
import DoorLeafDetail from './door-leaf-detail';
import { useKnobs } from '@/core/lib/quality.store';
import { AJAR, BAR, Bar, DOOR_OPEN, Leaf, STONE, WOOD, type Ref } from './opening-parts';
import { EntranceDoorOrnament } from '@/features/scene3d/presentation/hallway-parts';
import { isGlazed } from '@/features/scene3d/presentation/opening-cues';

export function Door({
  o,
  cutaway,
  thick,
  amount,
  known,
  sw,
  outside,
}: {
  o: Opening;
  cutaway: boolean;
  thick: number;
  amount: Ref;
  known: boolean;
  sw: { h: -1 | 1; n: -1 | 1 };
  outside?: 1 | -1;
}) {
  const FD = thick + 0.02;
  const w = o.width;
  const sill = o.sill;
  const full = sill + o.height;
  const top = cutaway ? Math.min(full, WALL_CUT_H) : full;
  const leafW = w - BAR * 2;
  const leafH = o.height - BAR;
  const glazed = isGlazed(o);
  const F = frameColor(o);
  const detailed = useKnobs().detail >= 1;
  const half = (top - sill) / 2;
  const glass = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: '#9bb8cc',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        roughness: 0.05,
        side: 2,
      }),
    [],
  );
  useEffect(() => () => glass.dispose(), [glass]);
  const swing = useRef<Group>(null);
  useFrame(() => {
    const g = swing.current;
    if (!g) return;
    const r = sw.h * sw.n * (known ? amount.current * DOOR_OPEN : AJAR);
    if (g.rotation.y !== r) g.rotation.y = r;
  });
  return (
    <group>
      <Bar p={[-w / 2 + BAR / 2, sill + half, 0]} s={[BAR, top - sill, FD]} color={F} />
      <Bar p={[w / 2 - BAR / 2, sill + half, 0]} s={[BAR, top - sill, FD]} color={F} />
      <Bar p={[0, sill + 0.02, 0]} s={[w, 0.04, FD + 0.06]} color={STONE} />
      {!cutaway && (
        <>
          <Bar p={[0, full - BAR / 2, 0]} s={[w, BAR, FD]} color={F} />
          {glazed ? (
            <>
              <Bar p={[0, sill + o.height / 2, 0]} s={[BAR * 0.8, o.height, FD * 0.7]} color={F} />
              <Leaf
                x={-w / 2 + BAR}
                hinge={-1}
                width={leafW / 2}
                y0={sill}
                height={leafH}
                max={DOOR_OPEN}
                amount={amount}
                known={known}
                inward={sw.n}
                material={glass}
              />
              <Leaf
                x={w / 2 - BAR}
                hinge={1}
                width={leafW / 2}
                y0={sill}
                height={leafH}
                max={DOOR_OPEN}
                amount={amount}
                known={known}
                inward={sw.n}
                material={glass}
              />
            </>
          ) : (
            <group ref={swing} position={[sw.h * (w / 2 - BAR - 0.021), 0, 0]}>
              <mesh position={[-sw.h * (leafW / 2), sill + leafH / 2, 0]} castShadow>
                <boxGeometry args={[leafW, leafH, 0.04]} />
                <meshStandardMaterial color={o.color ?? WOOD} roughness={0.75} />
              </mesh>
              {detailed ? (
                <DoorLeafDetail
                  x={-sw.h * (leafW / 2)}
                  width={leafW}
                  height={leafH}
                  y0={sill}
                  hinge={sw.h}
                  color={o.color ?? WOOD}
                />
              ) : (
                [1, -1].map((side) => (
                  <mesh
                    key={side}
                    position={[
                      -sw.h * (leafW - 0.1),
                      sill + Math.min(1.0, o.height * 0.48),
                      side * 0.045,
                    ]}
                  >
                    <boxGeometry args={[0.1, 0.03, 0.05]} />
                    <meshStandardMaterial color="#c9a95a" metalness={0.6} roughness={0.35} />
                  </mesh>
                ))
              )}
              {outside && <EntranceDoorOrnament x={-sw.h * (leafW / 2)} y0={sill} side={outside} />}
            </group>
          )}
        </>
      )}
    </group>
  );
}
