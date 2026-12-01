'use client';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { HALL_WALL, type Hallway } from '@/features/plans/domain/hallway.utils';
import { LIFT_CAR, LIFT_LEAF, type HallLook } from '@/features/plans/domain/hallway-look.utils';
import { useHallDoor } from '@/features/scene3d/application/use-hall-door';
import { Box, FLOOR_T, Glow, NONE } from '@/features/scene3d/presentation/hallway-parts';

const CASING = '#3a3d44';
const LEAF_H = 2.06;
const SQUEEZE = 0.78; // an open leaf folds into the jamb down to this much less than its closed width
const smooth = (p: number) => p * p * (3 - 2 * p);

/**
 * One face of the lift's doors on a wall: casing, the car's back panel, two centre-opening leaves that fold into the jambs as the door opens (scale and move only, nothing is rebuilt), the
 * floor indicator and the call button. Local +z points away from the wall into the corridor (or, drawn on the outside, into the street). Origin on the wall face at the floor.
 */
export function LiftFront({
  h,
  look,
  at,
  side,
  live,
}: {
  h: Hallway;
  look: HallLook['lift'];
  at: { x: number; z: number };
  side: 1 | -1;
  live: 'lift' | 'street';
}) {
  const amount = useHallDoor({
    h,
    state: look.state,
    entity: look.entity,
    at,
    side,
    speed: look.speed,
    live,
  });
  const leaves = useRef<(Group | null)[]>([]);
  const lw = look.width / 2 - 0.005;
  useFrame(() => {
    const open = smooth(amount.current);
    const s = 1 - SQUEEZE * open;
    leaves.current.forEach((g, i) => {
      if (!g) return;
      const k = i === 0 ? -1 : 1;
      g.scale.x = s;
      g.position.x = k * (look.width / 2 - (lw * s) / 2);
    });
  });
  const leaf = LIFT_LEAF[look.finish];
  const car = LIFT_CAR[look.interior];
  const frame = look.width + 0.38;
  return (
    <group>
      {[-1, 1].map((k) => (
        <Box
          key={k}
          p={[(k * (look.width + 0.19)) / 2, 1.12, 0.025]}
          s={[0.19, 2.24, 0.05]}
          color={CASING}
          rough={0.5}
          metal={0.4}
        />
      ))}
      <Box p={[0, 2.15, 0.025]} s={[frame, 0.18, 0.05]} color={CASING} rough={0.5} metal={0.4} />
      <Box
        p={[0, LEAF_H / 2, 0.012]}
        s={[look.width, LEAF_H, 0.02]}
        color={car.color}
        rough={car.rough}
        metal={car.metal}
      />
      {[0, 1].map((i) => (
        <group key={i} ref={(g) => void (leaves.current[i] = g)} position={[0, LEAF_H / 2, 0.06]}>
          <mesh castShadow receiveShadow raycast={NONE}>
            <boxGeometry args={[lw, LEAF_H, 0.03]} />
            <meshStandardMaterial
              color={leaf.color}
              roughness={leaf.rough}
              metalness={leaf.metal}
            />
          </mesh>
        </group>
      ))}
      {look.indicator && (
        <Glow p={[0, 2.3, 0.045]} s={[0.22, 0.08, 0.02]} color="#ffb347" base={1.2} boost={0.8} />
      )}
      {look.button && (
        <group position={[frame / 2 + 0.18, 0, 0]}>
          <Box p={[0, 1.1, 0.01]} s={[0.1, 0.24, 0.02]} color="#2a2d33" rough={0.5} metal={0.4} />
          <Glow
            p={[0, 1.15, 0.025]}
            s={[0.03, 0.03, 0.01]}
            color="#7be0ff"
            base={1.2}
            boost={0.8}
          />
          <Glow
            p={[0, 1.06, 0.025]}
            s={[0.03, 0.03, 0.01]}
            color="#7be0ff"
            base={1.2}
            boost={0.8}
          />
        </group>
      )}
    </group>
  );
}

/** The lift on the far wall: its doors on the corridor face, and, on the outer face, the street level doors the walker comes back in by. The street doors stand on the ground, `elevation` below the corridor floor. */
export function Lift({ h, x }: { h: Hallway; x: number }) {
  const zf = h.face + h.depth;
  return (
    <>
      <group position={[x, FLOOR_T, zf]} rotation={[0, Math.PI, 0]}>
        <LiftFront h={h} look={h.look.lift} at={{ x, z: zf }} side={-1} live="lift" />
      </group>
      <group position={[x, -h.elevation, zf + HALL_WALL]}>
        <LiftFront h={h} look={h.look.lift} at={{ x, z: zf + HALL_WALL }} side={1} live="street" />
      </group>
    </>
  );
}
