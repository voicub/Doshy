'use client';
import type { HallFeature, Hallway } from '@/features/plans/domain/hallway.utils';
import {
  Box,
  DOORS,
  FLOOR_T,
  Glow,
  NONE,
  Plate,
  WallDoor,
} from '@/features/scene3d/presentation/hallway-parts';

export function Lift() {
  return (
    <group>
      <Box p={[0, 1.12, 0.025]} s={[1.4, 2.24, 0.05]} color="#3a3d44" rough={0.5} metal={0.4} />
      {[-1, 1].map((k) => (
        <Box
          key={k}
          p={[k * 0.265, 1.03, 0.06]}
          s={[0.51, 2.06, 0.03]}
          color="#b7bcc2"
          rough={0.32}
          metal={0.75}
        />
      ))}
      <Glow p={[0, 2.3, 0.045]} s={[0.22, 0.08, 0.02]} color="#ffb347" base={1.2} boost={0.8} />
      <Box p={[0.88, 1.1, 0.01]} s={[0.1, 0.24, 0.02]} color="#2a2d33" rough={0.5} metal={0.4} />
      <Glow p={[0.88, 1.15, 0.025]} s={[0.03, 0.03, 0.01]} color="#7be0ff" base={1.2} boost={0.8} />
      <Glow p={[0.88, 1.06, 0.025]} s={[0.03, 0.03, 0.01]} color="#7be0ff" base={1.2} boost={0.8} />
    </group>
  );
}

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

/** Stairwell fire door with its running EXIT sign. Local +z points into the corridor. */

export function StairwellDoor() {
  return (
    <group>
      <Box p={[0, 1.07, 0.02]} s={[1.07, 2.14, 0.04]} color="#4a4f57" rough={0.5} metal={0.3} />
      <Box p={[0, 1.03, 0.045]} s={[0.95, 2.06, 0.03]} color="#79828c" rough={0.5} metal={0.35} />
      <Box p={[0, 1.55, 0.065]} s={[0.4, 0.6, 0.01]} color="#6f8794" rough={0.15} />
      <Box p={[0.3, 1.0, 0.07]} s={[0.04, 0.5, 0.03]} color="#c9ccd1" rough={0.35} metal={0.6} />
      <group position={[0, 2.34, 0.05]}>
        <Plate text="EXIT" w={0.46} h={0.17} fg="#5dff9c" bg="#06240f" glow={1.4} />
      </group>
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

export function Feature({ f, h }: { f: HallFeature; h: Hallway }) {
  const zf = h.face + h.depth;
  const zc = h.face + h.depth / 2;
  const y = FLOOR_T;
  if (f.wall === 'far') {
    return (
      <group position={[f.x, y, zf]} rotation={[0, Math.PI, 0]}>
        {f.kind === 'lift' ? (
          <Lift />
        ) : (
          <WallDoor
            color={DOORS[(((f.number ?? 4) / 2) % DOORS.length) | 0]}
            number={f.number ?? 4}
            mat={f.mat}
          />
        )}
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
      {f.kind === 'stairwell' ? <StairwellDoor /> : <EndWindow />}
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
          color="#fff0d0"
        />
      ))}
    </>
  );
}

/** The corridor's own walls, floor and slab. */
