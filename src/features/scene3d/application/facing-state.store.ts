'use client';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { MathUtils, type Object3D } from 'three';
import { create } from 'zustand';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { DEFAULT_AZIMUTH } from '@/features/plans/domain/room-isolate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import {
  deviceWalls,
  hangsOnWall,
  wallCuts,
  wallOfItem,
  type WallCut,
} from '@/features/scene3d/domain/wall-facing.utils';
import { useWalking } from '@/features/walkthrough/application/walk.store';
import { useLevel } from './use-level';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';

/**
 * Cut-away off = automatic: the walls that face the camera are cut, the ones behind stand (src/features/scene3d/domain/wall-facing.utils.ts has the rule). This file is the live side:
 * the azimuth the roles were last worked out for, and hooks that hand each wall (or wall piece, or the label layer) its own answer.
 */
const useFacing = create<{ azimuth: number }>(() => ({ azimuth: DEFAULT_AZIMUTH }));

/** The roles are recomputed when the camera has turned this far (degrees). Cheap, since what lies along each wall is cached per plan: only dot products are left. */
const STEP = 2;
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * Publishes the camera's azimuth in steps of STEP degrees (also while Cut-away is on, so the azimuth is fresh the moment it is switched off); the FacingDriver calls it every frame.
 * Walls re-render only when their own answer changes (see `useAutoCut`).
 */
export function publishFacing(az: number): void {
  if (turn(az, useFacing.getState().azimuth) >= STEP) useFacing.setState({ azimuth: az });
}

/** The azimuth (degrees) the walls were last worked out for. */
export const facingAzimuth = (): number => useFacing.getState().azimuth;

/** The last answer, kept for the hysteresis: it is only reused for the same plan and storey, so a plan switch or an edit starts from scratch. */
let last: {
  plan: unknown;
  level: string;
  azimuth: number;
  cuts: ReadonlyMap<string, WallCut>;
} | null = null;

/** Cut / tall for every building wall of a storey at this azimuth. The same Map comes back while no wall changes, so it is safe to use as a dependency. */
export function cutsAt(plan: Plan, level: string, azimuth: number): ReadonlyMap<string, WallCut> {
  const prev = last && last.plan === plan && last.level === level ? last : null;
  if (prev && prev.azimuth === azimuth) return prev.cuts; // every wall asks once per change: the first works it out
  const cuts = wallCuts(plan, level, azimuth, prev?.cuts);
  last = { plan, level, azimuth, cuts };
  return cuts;
}

/** Re-render when the parts of the plan the answer depends on change; the answer itself is worked out from the live plan (a piece being dragged elsewhere does not matter here). The walls that carry a device are part of it: the same Set comes back until a wall gains or loses its last device. */
function usePlanShape(): void {
  useStore((s) => s.plan.walls);
  useStore((s) => s.plan.rooms);
  useStore((s) => s.plan.levels);
  useStore((s) => deviceWalls(s.plan));
}

/**
 * Does a device hang on this wall, so it is never lowered (not by Cut-away All, not by the automatic cut, not by Room mode) and its wall pieces stay? Only the live view: the editing
 * views force every wall low so a piece can be picked. A wall subscribes to this one boolean, so moving furniture re-renders nothing here.
 */
export function useWallHeld(wallId: string | undefined): boolean {
  return useStore(
    (s) => wallId !== undefined && s.view === 'live' && deviceWalls(s.plan).has(wallId),
  );
}

/** Every building wall's answer on the storey being worked on while Cut-away is off; undefined while it is on (all walls are low then), on a storey that is not the active one, or while somebody walks (every wall stands). */
export function useAutoCuts(
  levelId: string,
  active: boolean,
): ReadonlyMap<string, WallCut> | undefined {
  usePlanShape();
  const manual = useStore((s) => s.cutaway);
  const walking = useWalking();
  return useFacing((s) =>
    manual || walking || !active ? undefined : cutsAt(useStore.getState().plan, levelId, s.azimuth),
  );
}

/** This wall's answer (undefined: not automatic, a fence, or somebody is walking: the walls stand). A wall subscribes to its own answer, so turning the camera re-renders only the walls that flip. */
export function useAutoCut(wallId: string | undefined): WallCut | undefined {
  const { id, active } = useLevel();
  usePlanShape();
  const manual = useStore((s) => s.cutaway);
  const walking = useWalking();
  return useFacing((s) =>
    manual || walking || !active || wallId === undefined
      ? undefined
      : cutsAt(useStore.getState().plan, id, s.azimuth).get(wallId),
  );
}

/** Is this wall piece out of the picture right now: Cut-away All, or its wall cut by the automatic cut? A piece on a wall that carries a device (its own wall, or a neighbour on it) stays. Ceiling pieces are never held. */
export function useWallPieceGone(
  item: Pick<Item, 'kind' | 'x' | 'y' | 'd' | 'level'>,
  wallMounted: boolean,
  cutaway: boolean,
): boolean {
  const walls = useStore((s) => s.plan.walls);
  const levels = useStore((s) => s.plan.levels);
  const wallId = useMemo(
    () => (wallMounted ? wallOfItem({ walls, levels }, item) : undefined),
    [wallMounted, walls, levels, item.x, item.y, item.d, item.level],
  );
  const held = useWallHeld(wallId !== undefined && hangsOnWall(item.kind) ? wallId : undefined);
  const cut = useAutoCut(wallId) === 'cut';
  return !held && (cutaway || cut);
}

const SQUASH_RATE = 8; // damp rate, the same as Room mode's growing and shrinking walls (isoState.ts): settles in about half a second

/**
 * Eases a group's height (scale y, from the floor up) to `target` (1 = as built). No geometry is rebuilt and nothing is cloned: a pillar that is cut is the same mesh, lower.
 * Reduced motion: instant. Keeps the frame pacer alive only while it moves.
 */
export function useSquash(ref: RefObject<Object3D | null>, target: number): void {
  const reduced = useReducedMotion();
  const k = useRef(target);
  useLayoutEffect(() => {
    if (reduced) k.current = target;
    if (ref.current) ref.current.scale.y = k.current;
  }, [ref, target, reduced]);
  useFrame((_, dt) => {
    if (k.current === target) return;
    k.current =
      Math.abs(k.current - target) < 0.002
        ? target
        : (keepAlive(), MathUtils.damp(k.current, target, SQUASH_RATE, Math.min(dt, 0.1)));
    if (ref.current) ref.current.scale.y = k.current;
  });
}

/**
 * The camera's azimuth (degrees) rounded to `step`, while Cut-away is off; null while it is on. For things that cannot follow the camera continuously and are rebuilt once per step
 * (the neighbours' trees: static instances), so they change a few times in a turn and not every frame.
 */
export function useAzimuthBucket(step: number): number | null {
  const manual = useStore((s) => s.cutaway);
  return useFacing((s) => (manual ? null : Math.round(s.azimuth / step) * step));
}
