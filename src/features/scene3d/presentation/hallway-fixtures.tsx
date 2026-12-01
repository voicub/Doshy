'use client';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import {
  STAIR_DOOR_H,
  STAIR_DOOR_W,
  type HallFeature,
  type Hallway,
} from '@/features/plans/domain/hallway.utils';
import { useHallDoor } from '@/features/scene3d/application/use-hall-door';
import { Lift } from '@/features/scene3d/presentation/hallway-lift';
import {
  Box,
  DOORS,
  FLOOR_T,
  Glow,
  NONE,
  Plate,
  WallDoor,
} from '@/features/scene3d/presentation/hallway-parts';

export function Extinguisher() {
  return (
    <group>
      <Box p={[0, 1.2, 0.07]} s={[0.3, 0.66, 0.14]} color="#b3262c" rough={0.5} />
      <Box p={[0, 1.2, 0.145]} s={[0.2, 0.52, 0.01]} color="#dfe8ee" rough={0.2} />
      <Box p={[0, 1.22, 0.152]} s={[0.07, 0.4, 0.01]} color="#c93a3a" rough={0.4} />
    </group>
  );
}

export function Mailboxes() {
  return (
    <group>
      <Box p={[0, 1.1, 0.045]} s={[1.14, 0.34, 0.09]} color="#7b8794" rough={0.45} metal={0.5} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <group key={i} position={[-0.47 + i * 0.188, 1.1, 0.092]}>
          <Box p={[0, 0.05, 0]} s={[0.15, 0.012, 0.01]} color="#15171b" />
          <Box p={[0, -0.07, 0]} s={[0.1, 0.03, 0.006]} color="#e8e4dc" />
        </group>
      ))}
    </group>
  );
}

const SWING = 1.65; // rad: how far the stairwell door opens (about 95 degrees), outward
const smooth = (p: number) => p * p * (3 - 2 * p);

/**
 * Stairwell fire door in the doorway of an end wall, with its running EXIT sign. Local +z points into the corridor. The leaf is hinged on its -x side and swings outward as a
 * walker comes near (or as the owner or the linked entity says), by rotation only. When the way out is blocked it stays shut.
 */
export function StairwellDoor({ h }: { h: Hallway }) {
  const look = h.look.stairDoor;
  const xe = h.stairEnd === 1 ? h.x1 : h.x0;
  const amount = useHallDoor({
    h,
    state: h.exit.clear ? look.state : 'closed',
    entity: look.entity,
    at: { x: xe, z: h.face + h.depth / 2 },
    side: 0,
    rate: 1.1,
  });
  const leaf = useRef<Group>(null);
  const gap = h.exit.clear; // a real doorway only where the way out is free: otherwise the door is painted on the wall and never swings
  useFrame(() => {
    if (leaf.current) leaf.current.rotation.y = gap ? smooth(amount.current) * SWING : 0;
  });
  const w = STAIR_DOOR_W;
  const lw = w - 0.05;
  return (
    <group>
      {gap ? (
        <>
          {[-1, 1].map((k) => (
            <Box
              key={k}
              p={[k * (w / 2 + 0.03), STAIR_DOOR_H / 2, 0.02]}
              s={[0.06, STAIR_DOOR_H, 0.04]}
              color="#4a4f57"
              rough={0.5}
              metal={0.3}
            />
          ))}
          <Box
            p={[0, STAIR_DOOR_H + 0.03, 0.02]}
            s={[w + 0.12, 0.06, 0.04]}
            color="#4a4f57"
            rough={0.5}
            metal={0.3}
          />
        </>
      ) : (
        <Box p={[0, 1.07, 0.02]} s={[1.07, 2.14, 0.04]} color="#4a4f57" rough={0.5} metal={0.3} />
      )}
      <group ref={leaf} position={[gap ? -lw / 2 : 0, 0, gap ? -0.06 : 0]}>
        <group position={[gap ? lw / 2 : 0, 0, gap ? 0 : 0.045]}>
          <Box p={[0, 1.03, 0]} s={[lw, 2.06, 0.03]} color={look.color} rough={0.5} metal={0.35} />
          {look.glass && (
            <Box p={[0, 1.55, 0.02]} s={[0.4, 0.6, 0.01]} color="#6f8794" rough={0.15} />
          )}
          <Box
            p={[0.3, 1.0, 0.025]}
            s={[0.04, 0.5, 0.03]}
            color="#c9ccd1"
            rough={0.35}
            metal={0.6}
          />
        </group>
      </group>
      {look.exitSign && (
        <group position={[0, 2.34, 0.05]}>
          <Plate text="EXIT" w={0.46} h={0.17} fg="#5dff9c" bg="#06240f" glow={1.4} />
        </group>
      )}
    </group>
  );
}

/** A fixed window in the far end wall, so the corridor has daylight. */

export function EndWindow() {
  return (
    <group>
      <Box p={[0, 1.5, 0.02]} s={[1.1, 1.3, 0.04]} color="#e8e4dc" />
      <mesh position={[0, 1.5, 0.045]} raycast={NONE}>
        <planeGeometry args={[0.94, 1.14]} />
        <meshStandardMaterial
          color="#a7c6d6"
          roughness={0.08}
          metalness={0.2}
          transparent
          opacity={0.55}
        />
      </mesh>
      <Box p={[0, 1.5, 0.05]} s={[0.04, 1.14, 0.02]} color="#e8e4dc" />
    </group>
  );
}

const NEIGHBOUR_COLOUR = (n: number) => DOORS[((n / 2) % DOORS.length) | 0];

export function Feature({ f, h }: { f: HallFeature; h: Hallway }) {
  const zf = h.face + h.depth;
  const zc = h.face + h.depth / 2;
  const y = FLOOR_T;
  const nb = h.look.neighbours;
  if (f.wall === 'far') {
    if (f.kind === 'lift') return <Lift h={h} x={f.x} />;
    return (
      <group position={[f.x, y, zf]} rotation={[0, Math.PI, 0]}>
        <WallDoor
          color={nb.color ?? NEIGHBOUR_COLOUR(f.number ?? 4)}
          number={f.number ?? 4}
          mat={f.mat}
          material={nb.material}
        />
      </group>
    );
  }
  if (f.wall === 'near') {
    return (
      <group position={[f.x, y, h.face]}>
        {f.kind === 'extinguisher' ? <Extinguisher /> : <Mailboxes />}
      </group>
    );
  }
  const xe = f.x === 1 ? h.x1 : h.x0;
  return (
    <group position={[xe, y, zc]} rotation={[0, -f.x * (Math.PI / 2), 0]}>
      {f.kind === 'stairwell' ? <StairwellDoor h={h} /> : <EndWindow />}
    </group>
  );
}

/** Slim emissive light strips along the top of the far wall. */

export function Lights({ h }: { h: Hallway }) {
  const zf = h.face + h.depth;
  const L = h.x1 - h.x0;
  const strips = L >= 5 ? 2 : 1;
  return (
    <>
      {Array.from({ length: strips }, (_, i) => (
        <Glow
          key={i}
          p={[h.x0 + (L * (i + 0.5)) / strips, 2.5, zf - 0.04]}
          s={[Math.min(1.4, L / strips - 0.6), 0.04, 0.08]}
          color={h.look.lightColor}
        />
      ))}
    </>
  );
}
