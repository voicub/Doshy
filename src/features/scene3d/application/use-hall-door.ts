import { useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { isLite, useQuality } from '@/core/lib/quality.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { isOpenState } from '@/features/devices/domain/ha-state.model';
import { hallDoorLive } from '@/features/scene3d/domain/hall-door.runtime';
import { planToHallway, type Hallway } from '@/features/plans/domain/hallway.utils';
import {
  SPEED_FACTOR,
  doorTarget,
  type LiftSpeed,
} from '@/features/plans/domain/hallway-look.utils';
import type { HallDoorState } from '@/features/plans/domain/plan.model';
import { useStore } from '@/features/plans/application/plans.store';
import { useWalk } from '@/features/walkthrough/application/walk.store';

/** Door travel per second at normal speed (a full open or close takes this long to the reciprocal): about a second, like a real lift door. */
const DOOR_RATE = 0.9;
/** A walker this near a door (m) opens an `auto` door. */
export const NEAR_REACH = 2;

/**
 * The 0..1 opening of one door of the corridor (a ref, moved every frame; nothing re-renders): it follows `doorTarget` (the owner's setting, the linked entity, a walker coming near)
 * at a steady speed, and jumps at once under reduced motion and on Eco and Light (a state change still applies, no frames are spent on it). `at` is the door in the corridor frame and
 * `side` which side of its wall the walker has to be on to open it (0 = either).
 */
export function useHallDoor(opts: {
  h: Hallway;
  state: HallDoorState;
  entity: string | null;
  at: { x: number; z: number };
  side: 1 | -1 | 0;
  speed?: LiftSpeed;
  live?: 'lift' | 'street';
  rate?: number;
}): MutableRefObject<number> {
  const { h, state, entity, at, side, speed = 'normal', live, rate = DOOR_RATE } = opts;
  const bound = useStore((s) => {
    const st = entity ? s.states[entity] : undefined;
    return st ? isOpenState(st) : undefined;
  });
  const calm = useReducedMotion();
  const lite = useQuality((s) => isLite(s.tier));
  const camera = useThree((s) => s.camera);
  const amount = useRef(0);
  useFrame((_, dt) => {
    let near = false;
    if (useWalk.getState().phase === 'walk') {
      const p = planToHallway(h, camera.position.x, camera.position.z);
      const onSide = side === 0 || (p.z - at.z) * side > -0.05;
      near = onSide && Math.hypot(p.x - at.x, p.z - at.z) <= NEAR_REACH;
    }
    const target = doorTarget(state, bound, near);
    const a = amount.current;
    const step = rate * SPEED_FACTOR[speed] * Math.min(dt, 0.1);
    const next = calm || lite ? target : a + Math.max(-step, Math.min(step, target - a));
    amount.current = next;
    if (live) hallDoorLive[live] = next;
    if (next !== target) keepAlive();
  });
  return amount;
}
