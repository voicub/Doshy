'use client';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { LIFT_CAR, LIFT_LEAF, type HallLook } from '@/features/plans/domain/hallway-look.utils';

const NONE = () => null;

/**
 * Size of the car relative to a real one. The car is built around the walker's head at this scale: from the middle of a closed box every view is the same at any scale, and a small
 * box is nearer than every wall of the corridor, so nothing else is drawn over it. The camera does not move for a ride.
 */
export const CABIN_SCALE = 0.12;
const W = 1.2;
const DEPTH_FRONT = 1.0; // from the walker to the doors
const DEPTH_BACK = 0.5;
const H = 2.3;
const smooth = (p: number) => p * p * (3 - 2 * p);

const Panel = ({
  p,
  s,
  color,
}: {
  p: [number, number, number];
  s: [number, number, number];
  color: string;
}) => (
  <mesh position={p} raycast={NONE}>
    <boxGeometry args={s} />
    <meshBasicMaterial color={color} toneMapped={false} />
  </mesh>
);

/**
 * The inside of the lift car, lit by itself (no lights are added to the scene): floor, ceiling with its light panel, three walls in the chosen interior, a handrail, the floor display and two
 * door leaves that slide apart when `doors` (a ref, 0 to 1) rises, with a bright landing behind them. Local -z is the way the walker faces.
 */
export default function WalkLiftCabin({
  look,
  doors,
}: {
  look: HallLook['lift'];
  doors: { current: number };
}) {
  const car = LIFT_CAR[look.interior];
  const leaf = LIFT_LEAF[look.finish];
  const leaves = useRef<(Group | null)[]>([]);
  const shake = useRef<Group>(null);
  useFrame(({ clock }) => {
    const open = smooth(doors.current);
    leaves.current.forEach((g, i) => {
      if (g) g.position.x = (i === 0 ? -1 : 1) * (W / 4 + open * (W / 4 + 0.02));
    });
    if (shake.current)
      shake.current.rotation.z = open > 0 ? 0 : Math.sin(clock.elapsedTime * 38) * 0.0015;
  });
  const z0 = -DEPTH_FRONT;
  const z1 = DEPTH_BACK;
  const zc = (z0 + z1) / 2;
  const L = z1 - z0;
  return (
    <group ref={shake}>
      <Panel p={[0, -0.02, zc]} s={[W, 0.04, L]} color="#2c2e33" />
      <Panel p={[0, 2.18, z0]} s={[W, 0.24, 0.04]} color={car.color} />
      <Panel p={[0, H + 0.02, zc]} s={[W, 0.04, L]} color="#f2efe6" />
      <Panel p={[0, H - 0.05, zc]} s={[0.7, 0.02, 0.5]} color="#ffffff" />
      <Panel p={[-W / 2 - 0.02, H / 2, zc]} s={[0.04, H, L]} color={car.color} />
      <Panel p={[W / 2 + 0.02, H / 2, zc]} s={[0.04, H, L]} color={car.color} />
      <Panel p={[0, H / 2, z1 + 0.02]} s={[W, H, 0.04]} color={car.color} />
      <Panel p={[0, 0.1, zc]} s={[W - 0.02, 0.2, L - 0.02]} color="#8d9299" />
      {[-1, 1].map((k) => (
        <Panel
          key={k}
          p={[k * (W / 2 - 0.03), 0.95, zc]}
          s={[0.04, 0.04, L - 0.2]}
          color="#c9ccd1"
        />
      ))}
      <Panel p={[0, 0.95, z1 - 0.03]} s={[W - 0.2, 0.04, 0.04]} color="#c9ccd1" />
      <Panel p={[0, H - 0.18, z0 + 0.03]} s={[0.2, 0.1, 0.02]} color="#15171b" />
      <Panel p={[0, H - 0.18, z0 + 0.045]} s={[0.12, 0.05, 0.01]} color="#ffb347" />
      <Panel p={[0, H / 2, z0 - 0.4]} s={[3, H + 1, 0.02]} color="#f6f2e8" />
      {[0, 1].map((i) => (
        <group key={i} ref={(g) => void (leaves.current[i] = g)} position={[0, 0, z0]}>
          <mesh position={[0, 1.03, 0]} raycast={NONE}>
            <boxGeometry args={[W / 2 - 0.01, 2.06, 0.03]} />
            <meshBasicMaterial color={leaf.color} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
