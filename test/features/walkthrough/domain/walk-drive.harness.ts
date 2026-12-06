import { bodyAt, stepFrame, type Body } from '@/features/walkthrough/domain/walk-physics.utils';
import { yawToward } from '@/features/walkthrough/domain/walk-move.utils';
import type { Walker, WalkWorld } from '@/features/walkthrough/domain/walk-collide.utils';

export type DriveOptions = {
  /** frames per second of the walk (the rig draws one body step per frame); default 60 */
  fps?: number;
  sprint?: boolean;
  /** press Space every this many frames (a hop on the stair); default never */
  jumpEvery?: number;
  /** give up after this long (s); default 20 */
  seconds?: number;
  /** keep aiming at the target every frame (a player turning the head); default: the heading is set once, like a held key without a mouse move */
  steer?: boolean;
};

/**
 * Walks a body toward `to` through the physics the rig runs (fixed ticks, the body's momentum, jumps): forward held, the heading aimed at the target. Stops once it has gone past
 * the target along the heading (or, steering, is within 15 cm of it), or after `seconds`. Returns the body after every frame, the first being the start.
 */
export function drive(
  world: WalkWorld,
  from: Walker,
  to: { x: number; y: number },
  o: DriveOptions = {},
): Body[] {
  const { fps = 60, sprint = false, jumpEvery = 0, seconds = 20, steer = false } = o;
  let body = bodyAt(from);
  let acc = 0;
  const path = [body];
  let yaw = yawToward(from, to);
  for (let i = 0; i < seconds * fps; i++) {
    const { x, y } = body.walker;
    if (steer) yaw = yawToward(body.walker, to);
    const left = Math.hypot(to.x - x, to.y - y);
    const ahead = (to.x - x) * Math.sin(yaw) - (to.y - y) * Math.cos(yaw); // what is left of the way along the heading
    if (steer ? left < 0.15 : ahead <= 0) break;
    const step = stepFrame(world, body, acc, 1 / fps, {
      intent: { forward: 1, strafe: 0, sprint },
      yaw,
      jump: jumpEvery > 0 && i % jumpEvery === 0,
      eye: 1.6,
    });
    [body, acc] = [step.body, step.acc];
    path.push(body);
  }
  return path;
}
