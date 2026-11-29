'use client';
import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshPhysicalMaterial } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { AJAR, BAR, Bar, DOOR_OPEN, STONE, type StyleProps } from './opening-parts';
import DoorLeafDetail from './door-leaf-detail';
import { useKnobs } from '@/core/lib/quality.store';

export const GOLD = '#c9a95a';

export const STEEL = '#b8bcc2';

export function Metal({
  p,
  s,
  color = STEEL,
}: {
  p: [number, number, number];
  s: [number, number, number];
  color?: string;
}) {
  return (
    <mesh position={p}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={color} metalness={0.6} roughness={0.35} />
    </mesh>
  );
}

/** Jambs, optional head and stone threshold; in cutaway the jambs stop at WALL_CUT_H and the head is skipped. `trim` = bar width. */

export function Frame({
  p,
  color,
  trim = BAR,
  head = true,
  threshold = true,
}: {
  p: StyleProps;
  color: string;
  trim?: number;
  head?: boolean;
  threshold?: boolean;
}) {
  const { o, cutaway, thick } = p;
  const FD = thick + 0.02;
  const w = o.width;
  const full = o.sill + o.height;
  const top = cutaway ? Math.min(full, WALL_CUT_H) : full;
  const mid = (o.sill + top) / 2;
  return (
    <>
      {top > o.sill && (
        <>
          <Bar p={[-w / 2 + trim / 2, mid, 0]} s={[trim, top - o.sill, FD]} color={color} />
          <Bar p={[w / 2 - trim / 2, mid, 0]} s={[trim, top - o.sill, FD]} color={color} />
        </>
      )}
      {threshold && <Bar p={[0, o.sill + 0.02, 0]} s={[w, 0.04, FD + 0.06]} color={STONE} />}
      {head && !cutaway && <Bar p={[0, full - trim / 2, 0]} s={[w, trim, FD]} color={color} />}
    </>
  );
}

/** Opaque hinged leaf. Hinge at x; hinge -1 = hinged on its left edge. Swings like the legacy Door (rotation.y = hinge * n * angle). `children` live in the leaf frame (origin on the hinge axis). */

export function SolidLeaf({
  p,
  x,
  hinge,
  width,
  y0,
  height,
  color,
  handle = true,
  children,
}: {
  p: StyleProps;
  x: number;
  hinge: 1 | -1;
  width: number;
  y0: number;
  height: number;
  color: string;
  handle?: boolean;
  children?: ReactNode;
}) {
  const { amount, known, sw } = p;
  const detailed = useKnobs().detail >= 1;
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const r = hinge * sw.n * (known ? amount.current * DOOR_OPEN : AJAR);
    if (g.rotation.y !== r) g.rotation.y = r;
  });
  const hy = y0 + Math.min(1.0, height * 0.48);
  return (
    <group ref={ref} position={[x, 0, 0]}>
      <mesh position={[-hinge * (width / 2), y0 + height / 2, 0]} castShadow>
        <boxGeometry args={[width, height, 0.04]} />
        <meshStandardMaterial color={color} roughness={0.75} />
      </mesh>
      {detailed && (
        <DoorLeafDetail
          x={-hinge * (width / 2)}
          width={width}
          height={height}
          y0={y0}
          hinge={hinge}
          color={color}
          handle={handle}
        />
      )}
      {handle &&
        !detailed &&
        [1, -1].map((side) => (
          <Metal
            key={side}
            p={[-hinge * (width - 0.08), hy, side * 0.045]}
            s={[0.1, 0.03, 0.05]}
            color={GOLD}
          />
        ))}
      {children}
    </group>
  );
}

export function GlassPanel({
  cx,
  width,
  y0,
  height,
  color,
  glass,
}: {
  cx: number;
  width: number;
  y0: number;
  height: number;
  color: string;
  glass: MeshPhysicalMaterial;
}) {
  const T = 0.04;
  const cy = y0 + height / 2;
  return (
    <group>
      <mesh position={[cx, cy, 0]} material={glass}>
        <planeGeometry args={[width, Math.max(0.01, height)]} />
      </mesh>
      <Bar p={[cx, y0 + T / 2, 0]} s={[width, T, 0.045]} color={color} />
      <Bar p={[cx, y0 + height - T / 2, 0]} s={[width, T, 0.045]} color={color} />
      <Bar p={[cx - (width - T) / 2, cy, 0]} s={[T, height, 0.045]} color={color} />
      <Bar p={[cx + (width - T) / 2, cy, 0]} s={[T, height, 0.045]} color={color} />
    </group>
  );
}

export function MeetingHandle({ p, y }: { p: StyleProps; y: number }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (g) g.visible = p.known && p.amount.current < 0.03;
  });
  return (
    <group ref={ref}>
      {[1, -1].map((side) => (
        <group key={side}>
          <Metal p={[-0.03, y, side * 0.035]} s={[0.022, 0.25, 0.025]} color={GOLD} />
          <Metal p={[0.03, y, side * 0.035]} s={[0.022, 0.25, 0.025]} color={GOLD} />
        </group>
      ))}
    </group>
  );
}
