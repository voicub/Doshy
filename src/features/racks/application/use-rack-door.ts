'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Object3D } from 'three';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { swingDone, swingStep, type Swing } from '@/features/racks/domain/rack-rig-door.utils';

const DEG = Math.PI / 180;

/**
 * Turns a door's leaf group about its hinge toward `target` degrees: a critically damped ease (rack-rig-door.utils.ts) that draws every frame while it moves and sleeps once it
 * has settled (no frame callback work, no `keepAlive`). `turn` = the layout's sign (positive swings outward). `instant` (Eco, Light, reduced motion) jumps there at once.
 */
export function useDoorSwing(
  leaf: RefObject<Object3D | null>,
  target: number,
  turn: 1 | -1,
  instant: boolean,
) {
  const invalidate = useThree((s) => s.invalidate);
  const swing = useRef<Swing>({ a: 0, v: 0 });
  const goal = useRef(target);
  const apply = () => {
    if (leaf.current) leaf.current.rotation.y = swing.current.a * DEG * turn;
  };
  useLayoutEffect(() => {
    goal.current = target;
    if (instant) {
      swing.current = { a: target, v: 0 };
      apply();
    }
    invalidate(); // the goal moved between frames
    // `apply` only reads refs and `turn`; the effect is about the goal
  }, [target, instant, turn, invalidate]);
  useFrame((_, dt) => {
    if (swingDone(swing.current, goal.current)) return;
    swing.current = swingStep(swing.current, goal.current, dt);
    apply();
    keepAlive(false); // a door is no shadow caster here: the sun's shadow pass is skipped
  });
}
