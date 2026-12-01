'use client';
import HallRide from './walk-hall-ride';
import WalkRig from './walk-rig';

/** Everything the scene mounts for a walk, in one lazy chunk and in this order: the first-person camera first, then the lift ride that reads where it put the camera. */
export default function WalkLayer() {
  return (
    <>
      <WalkRig />
      <HallRide />
    </>
  );
}
