'use client';
import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  MathUtils,
  Vector3,
  type OrthographicCamera,
  type PerspectiveCamera as PerspectiveCam,
} from 'three';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { clamp } from '@/core/utils/math-util.utils';
import { isLite, useQuality } from '@/core/lib/quality.store';
import { useStore } from '@/features/plans/application/plans.store';
import { buildWalkWorld, type WalkWorld } from '@/features/walkthrough/domain/walk-collide.utils';
import { roomNameAt } from '@/features/walkthrough/domain/walk-map.utils';
import { headBob, lookStep, type Intent } from '@/features/walkthrough/domain/walk-move.utils';
import {
  DIP_MAX,
  DIP_PER_SPEED,
  FLOOR_T,
  bodyAt,
  eyeUnder,
  stepFrame,
  type Body,
} from '@/features/walkthrough/domain/walk-physics.utils';
import { walkRig } from '@/features/walkthrough/domain/walk-light.runtime';
import { indoorAt, stepRig } from '@/features/walkthrough/domain/walk-light.utils';
import { levelSpot, walkStart } from '@/features/walkthrough/domain/walk-start.utils';
import { smoothVoxelTextures } from '@/features/garden/domain/textures.utils';
import { useWalk, useWalkPose } from '@/features/walkthrough/application/walk.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { isOrtho } from '@/features/scene3d/domain/camera.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import {
  NEAR,
  WALK_FOV,
  blendCamera,
  eyePose,
  isoPose,
  newPose,
  walkLens,
  type Pose,
} from './walk-camera.utils';
import { attachWalkInput } from './walk-events.utils';
import { walkInput } from '@/features/walkthrough/domain/walk-input.utils';
import { REACH_CROSSHAIR, createPicker, describe } from './walk-pick.utils';
import WalkCeiling from './walk-ceiling';

const FAR = 60; // m: nothing is drawn beyond it
const FAR_ECO = 32;
const MAX_DT = 0.25; // s: the longest frame the walker's clock follows (a tab coming back from sleep must not fling them across the house)
const ENTER_S = 1.5;
const EXIT_S = 1.2;
const TURN_RATE = 1.7; // rad/s: the arrow keys
const DIP_EASE = 14; // damp rate of the landing dip going away
const HEIGHT_EASE = 12; // damp rate of the eye following the floor on stairs
const POSE_EVERY_MS = 100; // the mini-map and room name are told this often
const AIM_EVERY_MS = 120;
const smooth = (p: number): number => p * p * (3 - 2 * p);

/** Everything about one walk that changes every frame: kept in a ref, never in React state. */
type Session = {
  body: Body;
  /** Physics time not yet spent (s): see stepFrame. */
  acc: number;
  /** How far the eye has sunk from the last landing (m); zero under reduced motion. */
  dip: number;
  yaw: number;
  pitch: number;
  /** The height the eye follows: the feet themselves in the air, else the floor under them, eased so a staircase is a glide and not a step. */
  drawH: number;
  /** 0..1 progress of the flight in or out. */
  t: number;
  ortho: OrthographicCamera | null;
  /** The isometric end of the flight, the walking end, and where the flight out began. */
  iso: Pose;
  eye: Pose;
  exitFrom: Pose;
  poseAt: number;
  aimAt: number;
  aimDirty: boolean;
  /** Is the walker under a roof (the lighting rig eases toward it): checked a few times a second, not every frame. */
  inside: boolean;
};

function controlsTarget(state: RootState): Vector3 | null {
  const c = state.controls;
  return c && 'target' in c && c.target instanceof Vector3 ? c.target : null;
}

/** Begin a walk at the chosen start, or null when the plan has nowhere to stand. The camera is still the isometric one at this point. */
function open(
  state: RootState,
  plan: Plan,
  world: WalkWorld,
  from: string | null,
  eye: number,
): Session | null {
  const start = walkStart(plan, world, from);
  if (!start) return null;
  const cam = state.camera;
  const ortho = isOrtho(cam) ? cam : null;
  const target = controlsTarget(state);
  const s: Session = {
    body: bodyAt(start.walker),
    acc: 0,
    dip: 0,
    yaw: start.yaw,
    pitch: 0,
    drawH: start.walker.h,
    t: 0,
    ortho,
    iso: newPose(),
    eye: newPose(),
    exitFrom: newPose(),
    poseAt: 0,
    aimAt: 0,
    aimDirty: true,
    inside: indoorAt(plan, start.walker.level, start.walker.x, start.walker.y),
  };
  walkRig.room = s.inside ? 1 : 0; // a walk starts at home in the room it is in
  eyePose(start.walker.x, start.walker.h + FLOOR_T + eye, start.walker.y, start.yaw, 0, s.eye);
  if (ortho && target) isoPose(ortho, target, s.iso);
  else s.t = 1; // no isometric camera to fly from (or no point it looks at): start in place
  return s;
}

const held = (k: ReadonlySet<string>, ...codes: string[]): number =>
  codes.some((c) => k.has(c)) ? 1 : 0;

const NO_KEYS: ReadonlySet<string> = new Set();
const NO_STICK: Intent = { forward: 0, strafe: 0, sprint: false };

/** One frame of walking: turn the head, then let the body (ground walking and jumping, walk-physics.utils.ts) take the frame's time. Returns whether anything moved. */
function walk(
  s: Session,
  world: WalkWorld,
  plan: Plan,
  dt: number,
  reduced: boolean,
  eye: number,
): boolean {
  const tele = walkInput.teleport;
  if (tele) {
    walkInput.teleport = null;
    s.body = bodyAt({ x: tele.x, y: tele.y, level: tele.level, h: tele.h, ramp: null });
    [s.acc, s.yaw, s.pitch, s.drawH, s.dip] = [0, tele.yaw, 0, tele.h, 0];
  }
  const locked = walkInput.locked;
  if (locked) [walkInput.yaw, walkInput.pitch, walkInput.jump] = [0, 0, false];
  const k = locked ? NO_KEYS : walkInput.keys;
  const turn = held(k, 'ArrowRight') - held(k, 'ArrowLeft');
  const asked = walkInput.yaw !== 0 || walkInput.pitch !== 0 || turn !== 0;
  const look = lookStep(
    { yaw: s.yaw, pitch: s.pitch },
    walkInput.yaw + turn * TURN_RATE * dt,
    walkInput.pitch,
    1,
  );
  walkInput.yaw = walkInput.pitch = 0;
  [s.yaw, s.pitch] = [look.yaw, look.pitch];

  const stick = locked ? NO_STICK : walkInput.stick;
  const intent = {
    forward: clamp(
      held(k, 'KeyW', 'ArrowUp') - held(k, 'KeyS', 'ArrowDown') + stick.forward,
      -1,
      1,
    ),
    strafe: clamp(held(k, 'KeyD') - held(k, 'KeyA') + stick.strafe, -1, 1),
    sprint: k.has('ShiftLeft') || k.has('ShiftRight') || stick.sprint,
  };
  const pressed = walkInput.jump;
  walkInput.jump = false;
  if (locked) walkInput.crouch = false; // a lift ride stands you up
  const hold = k.has('ControlLeft') || k.has('ControlRight');
  if (pressed && s.body.stance > 0 && !hold) walkInput.crouch = false; // Space while crouched stands up (the press itself is not a jump: walk-physics.utils.ts)
  const from = s.body.walker;
  const frame = stepFrame(world, { ...s.body, impact: 0 }, s.acc, dt, {
    intent,
    yaw: s.yaw,
    jump: pressed,
    eye,
    canJump: !locked,
    crouch: walkInput.crouch || hold,
    snap: reduced || locked,
  });
  [s.body, s.acc] = [frame.body, frame.acc];
  const moved = Math.hypot(s.body.walker.x - from.x, s.body.walker.y - from.y);
  if (walkInput.level && walkInput.level !== s.body.walker.level) {
    const spot = levelSpot(plan, world, walkInput.level, s.body.walker.x, s.body.walker.y);
    if (spot) s.body = bodyAt(spot);
  }
  walkInput.level = null;
  if (!reduced && s.body.impact > 0) s.dip = Math.min(DIP_MAX, s.body.impact * DIP_PER_SPEED);
  const dipping = s.dip > 0.0005;
  s.dip = reduced || !dipping ? 0 : MathUtils.damp(s.dip, 0, DIP_EASE, dt);
  const settled = Math.abs(s.drawH - s.body.walker.h) < 0.002;
  // in the air the eye is the feet: it follows the jump at once; on the floor it eases to the floor's height (a staircase is a glide, not a step)
  s.drawH = s.body.air
    ? s.body.feet
    : reduced || settled
      ? s.body.walker.h
      : MathUtils.damp(s.drawH, s.body.walker.h, HEIGHT_EASE, dt);
  const stancing = s.body.stance > 0 && s.body.stance < 1; // the eye is still sinking or rising
  return asked || moved > 0 || !settled || s.body.air || dipping || pressed || stancing;
}

/** Tell the mini-map, the room name and the level chip where the walker is (a few times a second, and only when it changed). */
function publish(s: Session, plan: Plan, now: number): void {
  if (now < s.poseAt) return;
  s.poseAt = now + POSE_EVERY_MS;
  const { x, y, level } = s.body.walker;
  const was = useWalkPose.getState();
  if (Math.hypot(was.x - x, was.y - y) > 0.03 || Math.abs(was.yaw - s.yaw) > 0.02)
    useWalkPose.setState({ x, y, yaw: s.yaw });
  const walk = useWalk.getState();
  walk.setLevel(level);
  walk.setRoom(roomNameAt(plan, level, x, y));
  walk.setCrouched(s.body.stance > 0.5);
  s.inside = indoorAt(plan, level, x, y);
}

/**
 * The first-person camera: mounted for the whole walk (flight in, walking, flight out). It takes over as the scene's camera (and gives the isometric one back when it
 * unmounts, so the Rig finds it exactly as it left it), reads the keys, mouse and joystick (walk-events.utils.ts, WalkJoystick) and moves a walker through the plan (src/features/walkthrough/domain/walk-collide.utils.ts).
 * Frames are asked for only while something moves, so a walker standing still costs the scene nothing.
 */
export default function WalkRig() {
  const get = useThree((s) => s.get);
  const gl = useThree((s) => s.gl);
  const plan = useStore((s) => s.plan);
  const reduced = useReducedMotion();
  const far = useQuality((s) => (isLite(s.tier) ? FAR_ECO : FAR));
  const lite = useQuality((s) => isLite(s.tier)); // Eco and Light stay static: the lighting rig takes its value at once instead of easing between rooms
  const world = useMemo(() => buildWalkWorld(plan), [plan]);
  const now = useRef({ plan, world, reduced, far, lite });
  now.current = { plan, world, reduced, far, lite };
  const cam = useRef<PerspectiveCam>(null);
  const ses = useRef<Session | null>(null);
  if (ses.current === null)
    ses.current = open(get(), plan, world, useWalk.getState().from, useWalk.getState().eye);
  if (ses.current && reduced) ses.current.t = 1;
  const picker = useMemo(
    () => createPicker(get, () => ses.current?.body.walker.level ?? ''),
    [get],
  );
  const phase = useWalk((s) => s.phase);

  useEffect(() => {
    if (!ses.current) {
      useWalk.getState().setNote('There is nowhere to stand in this plan yet. Draw a room first.');
      useWalk.getState().finished();
      return;
    }
    return attachWalkInput(gl.domElement, picker);
  }, [gl, picker]);
  useEffect(() => picker.refresh(), [plan, picker]);
  // the new camera is made the default at mount and sits at the origin until the first frame callback: put it where the flight starts before anything is drawn with it
  useLayoutEffect(() => {
    const c = cam.current;
    const s = ses.current;
    if (c && s) blendCamera(c, s.iso, s.eye, s.t, 1 - s.t, now.current.far);
  }, []);
  useEffect(() => {
    walkRig.on = true;
    smoothVoxelTextures(true); // the voxel textures of Eco and Light are magnified smoothly while walking
    return () => {
      walkRig.on = false; // what the sky driver reads: the isometric view is lit as it always was
      walkRig.amount = 0;
      smoothVoxelTextures(false);
    };
  }, []);
  useEffect(() => {
    const c = cam.current;
    const s = ses.current;
    if (phase !== 'exit' || !c || !s) return;
    if (document.pointerLockElement) document.exitPointerLock();
    s.exitFrom.pos.copy(c.position);
    s.exitFrom.quat.copy(c.quaternion);
    s.exitFrom.fov = c.fov;
    s.t = 0;
  }, [phase]);

  useFrame((state, rawDt) => {
    const s = ses.current;
    const c = cam.current;
    if (!s || !c) return;
    const dt = Math.min(rawDt, MAX_DT); // a slow computer still walks at real speed: stepWalker takes a long move in short pieces, so a long frame cannot tunnel through a wall
    const { phase: ph, eye, bob, lighting } = useWalk.getState();
    const { world: w, plan: p, reduced: calm, far: farPlane, lite: still } = now.current;
    const t = performance.now();
    const amount = ph === 'exit' ? 1 - smooth(s.t) : ph === 'enter' ? smooth(s.t) : 1; // the rig grows over the flight in and fades over the flight out
    const rigDt = { mode: lighting, amount, inside: s.inside, dt, snap: calm || still };
    if (stepRig(walkRig, rigDt)) keepAlive(false);
    if (ph === 'exit') {
      const target = controlsTarget(state);
      if (!s.ortho || !target || calm) return useWalk.getState().finished();
      isoPose(s.ortho, target, s.iso);
      s.t = Math.min(1, s.t + dt / EXIT_S);
      blendCamera(c, s.exitFrom, s.iso, smooth(s.t), smooth(s.t), farPlane);
      if (s.t >= 1) useWalk.getState().finished();
      else keepAlive(false);
      return;
    }
    const active = ph === 'walk' ? walk(s, w, p, dt, calm, eye) : false;
    const speed = Math.hypot(s.body.v.x, s.body.v.y);
    const bobY = bob && !calm && !s.body.air ? headBob(s.body.travelled, speed) : 0;
    const { x, y } = s.body.walker;
    eyePose(
      x,
      s.drawH + FLOOR_T + eyeUnder(w, s.body, eye) + bobY - s.dip,
      y,
      s.yaw,
      s.pitch,
      s.eye,
    );
    if (ph === 'enter') {
      s.t = Math.min(1, s.t + dt / ENTER_S);
      blendCamera(c, s.iso, s.eye, smooth(s.t), 1 - smooth(s.t), farPlane);
      if (s.t >= 1) useWalk.getState().arrived();
      else keepAlive(false);
      return;
    }
    c.position.copy(s.eye.pos);
    c.quaternion.copy(s.eye.quat);
    if (c.fov !== WALK_FOV || c.near !== NEAR || c.far !== farPlane) walkLens(c, farPlane);
    publish(s, p, t);
    s.aimDirty ||= active;
    if (active) keepAlive(false);
    const hold = !window.matchMedia('(pointer: coarse)').matches && t >= walkInput.aimHold;
    if (s.aimDirty && hold) {
      if (t < s.aimAt) return keepAlive(false); // throttled: come back for it, or an aim taken mid-turn would stay on screen
      s.aimAt = t + AIM_EVERY_MS;
      s.aimDirty = false;
      c.updateMatrixWorld(); // the picker's ray starts from the camera's matrix, which is otherwise only brought up to date when the frame is drawn
      const hit = picker.at(0, 0, REACH_CROSSHAIR);
      useWalk.getState().setAim(hit && describe(hit.id));
    }
  });

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault fov={10} near={12} far={340} />
      {phase === 'walk' && <WalkCeiling />}
    </>
  );
}
