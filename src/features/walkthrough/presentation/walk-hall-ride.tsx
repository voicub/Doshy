'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3, type Group } from 'three';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { isLite, useQuality } from '@/core/lib/quality.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { hallwayOf } from '@/features/plans/domain/hallway.utils';
import { normalizeHallLook } from '@/features/plans/domain/hallway-look.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { hallDoorLive } from '@/features/scene3d/domain/hall-door.runtime';
import { buildWalkWorld } from '@/features/walkthrough/domain/walk-collide.utils';
import { liftGeo } from '@/features/walkthrough/domain/walk-hall.utils';
import { walkInput } from '@/features/walkthrough/domain/walk-input.utils';
import {
  liftArrival,
  liftSide,
  type LiftArrival,
  type LiftSide,
} from '@/features/walkthrough/domain/walk-lift.utils';
import {
  rideFrame,
  rideTimes,
  type RideKind,
  type RideStage,
  type RideTimes,
} from '@/features/walkthrough/domain/walk-ride.utils';
import { setWalkFade } from '@/features/walkthrough/application/walk-fade.store';
import { useWalk } from '@/features/walkthrough/application/walk.store';
import WalkLiftCabin, { CABIN_SCALE } from './walk-lift-cabin';

/** A walker steps into the lift only once its doors are this far open. */
const OPEN_ENOUGH = 0.85;
/** ...and only while walking at them: how squarely they face the doors (cosine of the angle). */
const FACING = 0.35;
const VEIL_MIN_MS = 80;
const FORWARD_KEYS = ['KeyW', 'ArrowUp'];
const FALLBACK_LIFT = normalizeHallLook(undefined).lift;

type Run = {
  t: number;
  to: LiftSide;
  stage: RideStage | null;
  times: RideTimes;
  dest: LiftArrival;
};

/**
 * The lift ride, mounted beside the first-person camera. A walker who walks at the lift's open doors (from the corridor, or from the street at the foot of the facade) is carried to the
 * other side: the picture darkens, the inside of the car is drawn around their head (it never moves the camera), the car rides, its doors open, and the walker is set down in front of the
 * open doors at the other end, facing out. Input is locked for the ride. Reduced motion skips it (the walker is simply there); Eco and Light take a short one.
 */
export default function HallRide() {
  const plan = useStore((s) => s.plan);
  const hall = useMemo(() => hallwayOf(plan), [plan]);
  const geo = useMemo(() => (hall ? liftGeo(hall) : null), [hall]);
  const calm = useReducedMotion();
  const lite = useQuality((s) => isLite(s.tier));
  const camera = useThree((s) => s.camera);
  const run = useRef<Run | null>(null);
  const doors = useRef(0);
  const car = useRef<Group>(null);
  const [riding, setRiding] = useState(false);
  const aim = useRef(new Vector3());
  const yaw = useRef(0);

  const cancel = () => {
    if (!run.current && !walkInput.locked) return;
    run.current = null;
    walkInput.locked = false;
    setWalkFade(0, 0);
    setRiding(false);
  };
  useEffect(() => cancel, []); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (to: LiftSide) => {
    if (!hall || !geo) return;
    const world = buildWalkWorld(plan);
    const dest = liftArrival(world, geo, to);
    if (!dest) return;
    const kind: RideKind = calm ? 'none' : lite ? 'short' : 'full';
    const times = rideTimes(kind, hall.look.lift.speed);
    camera.getWorldDirection(aim.current);
    yaw.current = Math.atan2(-aim.current.x, -aim.current.z);
    doors.current = 0;
    run.current = { t: 0, to, stage: null, times, dest };
    walkInput.locked = true;
    walkInput.keys.clear();
  };

  /** Does the walker want to go in: pressing into open doors and walking at them. */
  const boarding = (): LiftSide | null => {
    if (!hall || !geo || useWalk.getState().level !== buildWalkWorld(plan).ground) return null;
    const side = liftSide(hall, geo, camera.position.x, camera.position.z);
    if (!side) return null;
    if ((side === 'hall' ? hallDoorLive.lift : hallDoorLive.street) < OPEN_ENOUGH) return null;
    const forward =
      FORWARD_KEYS.some((k) => walkInput.keys.has(k)) || walkInput.stick.forward > 0.3;
    if (!forward) return null;
    camera.getWorldDirection(aim.current);
    const into = side === 'hall' ? 1 : -1; // out of the building is the facade's normal
    return (aim.current.x * hall.nx + aim.current.z * hall.ny) * into > FACING
      ? side === 'hall'
        ? 'street'
        : 'hall'
      : null;
  };

  useFrame((_, rawDt) => {
    if (useWalk.getState().phase !== 'walk') return cancel();
    const r = run.current;
    if (!r) {
      const to = boarding();
      if (to) begin(to);
      return;
    }
    r.t += Math.min(rawDt, 0.1);
    const f = rideFrame(r.t, r.times);
    doors.current = f.doors;
    if (f.stage !== r.stage) {
      r.stage = f.stage;
      if (f.stage === 'dim') setWalkFade(1, Math.max(VEIL_MIN_MS, f.length * 1000));
      if (f.stage === 'cabin') {
        setWalkFade(0, Math.min(300, f.length * 400));
        setRiding(true);
      }
      if (f.stage === 'dark') setWalkFade(1, Math.max(VEIL_MIN_MS, f.length * 1000));
      if (f.stage === 'arrive' || f.stage === 'done') {
        walkInput.teleport = r.dest;
        setRiding(false);
        setWalkFade(0, Math.max(VEIL_MIN_MS, f.length * 1000));
      }
      if (f.stage === 'done') {
        run.current = null;
        walkInput.locked = false;
        return;
      }
    }
    if (car.current) {
      car.current.position.copy(camera.position);
      car.current.position.y -= useWalk.getState().eye * CABIN_SCALE;
    }
    keepAlive(false);
  });

  if (!riding) return null;
  return (
    <group ref={car} scale={CABIN_SCALE} rotation={[0, yaw.current, 0]}>
      <WalkLiftCabin look={hall?.look.lift ?? FALLBACK_LIFT} doors={doors} />
    </group>
  );
}
