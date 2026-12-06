import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  AIR_CONTROL,
  BUFFER_S,
  COYOTE_S,
  GRAVITY,
  HEAD_CLEAR,
  FLOOR_T,
  JUMP_PEAK,
  JUMP_SPEED,
  TICK,
  bodyAt,
  feetCeiling,
  stepBody,
  stepFrame,
  type Body,
  type Drive,
} from '@/features/walkthrough/domain/walk-physics.utils';
import {
  buildWalkWorld,
  ceilingOf,
  stepWalker,
  standAt,
  type WalkWorld,
} from '@/features/walkthrough/domain/walk-collide.utils';
import { EYE_DEFAULT } from '@/features/walkthrough/domain/walk-move.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Item, Opening, Plan, Room, Wall } from '@/features/plans/domain/plan.model';

const wall = (id: string, ax: number, ay: number, bx: number, by: number): Wall => ({
  id,
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
  style: 'plaster',
});
const room = (id: string, x: number, y: number, w: number, h: number): Room => ({
  id,
  name: id,
  x,
  y,
  w,
  h,
  color: '#fff',
  floor: 'wood',
});
const opening = (id: string, wallId: string): Opening => ({
  id,
  wallId,
  t: 0.5,
  width: 0.9,
  type: 'door',
  sill: 0,
  height: 2.1,
});
const item = (id: string, kind: string, x: number, y: number): Item => {
  const d = CATALOG[kind];
  return { id, kind, x, y, rot: 0, w: d.w, d: d.d, h: d.h };
};
const plan = (p: Partial<Plan>): Plan => ({
  walls: [],
  openings: [],
  rooms: [room('r', 0, 0, 10, 10)],
  items: [],
  ...p,
});
const world = (p: Partial<Plan> = {}): WalkWorld => buildWalkWorld(plan(p));
const stand = (w: WalkWorld, x: number, y: number, level = 'L0'): Body => {
  const s = standAt(w, level, x, y);
  assert.ok(s, `no floor at ${x},${y}`);
  return bodyAt(s);
};

const IDLE: Drive = {
  intent: { forward: 0, strafe: 0, sprint: false },
  yaw: 0,
  jump: false,
  eye: EYE_DEFAULT,
};
const press: Drive = { ...IDLE, jump: true };
/** Run ticks of `TICK` seconds with `drive` (a press only on the first tick) and record each state. */
const ticks = (w: WalkWorld, from: Body, n: number, drive: Drive = IDLE): Body[] => {
  const out: Body[] = [];
  let b = from;
  for (let i = 0; i < n; i++)
    out.push((b = stepBody(w, b, i === 0 ? drive : { ...drive, jump: false }, TICK)));
  return out;
};
const near = (a: number, b: number, eps: number) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
const peak = (path: Body[]) => Math.max(...path.map((b) => b.feet));
/** Heading +x at full pace (yaw = pi/2). */
const EAST: Drive = { ...IDLE, intent: { forward: 1, strafe: 0, sprint: false }, yaw: Math.PI / 2 };

test('the launch speed is the one that reaches the documented peak', () => {
  near((JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY), JUMP_PEAK, 1e-12);
});

test('a standing jump rises to the peak, comes down after the expected time and lands without drifting', () => {
  const w = world();
  const start = stand(w, 5, 5);
  const path = ticks(w, start, Math.ceil(1 / TICK), press);
  near(peak(path), JUMP_PEAK, 0.01);
  const landed = path.findIndex((b, i) => i > 0 && !b.air);
  assert.ok(landed > 0, 'came back down');
  near((landed + 1) * TICK, 2 * (JUMP_SPEED / GRAVITY), 2 * TICK);
  const end = path[landed];
  assert.equal(end.feet, end.walker.h);
  assert.equal(end.vz, 0);
  assert.ok(end.impact > 3 && end.impact < JUMP_SPEED + 0.1, `landing speed ${end.impact}`);
  assert.equal(end.walker.x, 5);
  assert.equal(end.walker.y, 5);
});

test('the arc is the same at any frame rate', () => {
  const w = world();
  const run = (fps: number) => {
    let b = stand(w, 5, 5);
    let acc = 0;
    let top = 0;
    let airTime = 0;
    for (let i = 0; i < fps; i++) {
      const r = stepFrame(w, b, acc, 1 / fps, i === 0 ? press : IDLE);
      [b, acc] = [r.body, r.acc];
      top = Math.max(top, b.feet);
      if (b.air) airTime += 1 / fps;
    }
    return { top, airTime, b };
  };
  const [a, b, c] = [run(30), run(60), run(144)];
  for (const r of [a, b, c]) {
    near(r.top, JUMP_PEAK, 0.02);
    assert.equal(r.b.air, false);
  }
  near(a.airTime, b.airTime, 0.04);
  near(c.airTime, b.airTime, 0.04);
});

test('the same input gives exactly the same path', () => {
  const w = world();
  const a = ticks(w, stand(w, 3, 3), 300, { ...EAST, jump: true });
  const b = ticks(w, stand(w, 3, 3), 300, { ...EAST, jump: true });
  assert.deepEqual(a, b);
});

test('a held jump key is one jump: no second jump until the press is made again', () => {
  const w = world();
  const air = ticks(w, stand(w, 5, 5), 30, press).at(-1)!;
  assert.ok(air.air);
  const again = ticks(w, air, 1, press)[0];
  assert.ok(again.vz < air.vz, 'no new impulse in the air (no double jump)');
});

test('air control is weaker than on the floor and a sprint is not a speed boost in the air', () => {
  const w = world();
  const gnd = ticks(w, stand(w, 2, 5), 60, EAST).at(-1)!;
  const sky = ticks(w, stand(w, 2, 5), 60, { ...EAST, jump: true }).at(-1)!;
  assert.ok(sky.air);
  assert.ok(sky.v.x < gnd.v.x, `${sky.v.x} should lag ${gnd.v.x}`);
  assert.ok(AIR_CONTROL < 1);
});

test('a ceiling stops the rise: the head bumps and the jumper falls back', () => {
  const w = world({ levels: [{ id: 'L0', name: 'Ground', elevation: 0, height: 2.6 }] }); // walls 2.4 m
  const tall = { ...press, eye: 1.9 };
  const cap = 2.4 - FLOOR_T - 1.9 - HEAD_CLEAR;
  near(feetCeiling(w, stand(w, 5, 5).walker, 1.9), cap, 1e-9);
  const path = ticks(w, stand(w, 5, 5), 200, tall);
  near(peak(path), cap, 1e-9);
  assert.ok(cap < JUMP_PEAK, 'the ceiling is what limits this jump');
  const top = path.findIndex((b) => b.feet === cap);
  assert.equal(path[top].vz, 0, 'the rise stops at the ceiling');
  assert.ok(path[top + 3].feet < cap, 'and then it falls');
});

test('with no room under the ceiling nothing happens, and the press is used up', () => {
  const w = world({ levels: [{ id: 'L0', name: 'Ground', elevation: 0, height: 2.3 }] }); // walls 2.1 m
  const path = ticks(w, stand(w, 5, 5), 30, { ...press, eye: 1.9 });
  assert.ok(path.every((b) => !b.air && b.feet === b.walker.h));
  assert.equal(path[0].buffer, 0);
});

test('a jump on a lower storey uses that storey ceiling, the upper one its own', () => {
  const levels = [
    { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
    { id: 'L1', name: 'Up', elevation: 2.78, height: 2.4 },
  ];
  const w = world({
    levels,
    rooms: [room('a', 0, 0, 10, 10), { ...room('b', 0, 0, 10, 10), level: 'L1' }],
  });
  const tall = { ...press, eye: 1.9 };
  const low = ticks(w, stand(w, 5, 5), 200, tall);
  const up = ticks(w, stand(w, 5, 5, 'L1'), 200, tall);
  near(peak(low), JUMP_PEAK, 0.01); // 2.58 - 0.06 - 1.9 - 0.12 = 0.5: just enough
  assert.ok(peak(up) - 2.78 < 0.2 - 0.001, 'the upper storey is lower');
});

test('a jump never crosses a wall: it stops at the wall like a step', () => {
  const w = world({ walls: [wall('w', 6, 0, 6, 10)] });
  const path = ticks(w, stand(w, 4, 5), 600, { ...EAST, jump: true });
  const end = path.at(-1)!;
  assert.ok(end.walker.x < 6 - 0.25, `stopped short of the wall: ${end.walker.x}`);
  assert.ok(
    path.every((b) => b.walker.x < 6),
    'never on the far side',
  );
});

test('furniture is not a floor: a jump toward a sofa is stopped by it and never lands on it', () => {
  const w = world({ items: [item('s', 'dc_sofa_modern_2', 6, 5)] });
  const path = ticks(w, stand(w, 3, 5), 600, { ...EAST, jump: true });
  assert.ok(
    path.every((b) => b.walker.h === 0),
    'the floor under the walker is always the floor',
  );
  assert.ok(
    path.at(-1)!.walker.x < 6 - 0.25 - CATALOG.dc_sofa_modern_2.w / 2 + 0.01,
    'stopped before the sofa',
  );
  assert.equal(path.at(-1)!.feet, 0);
});

test('a raised floor within reach is landed on; a higher one is a wall', () => {
  const at = (elevation: number) =>
    world({ levels: [{ id: 'L0', name: 'Ground', elevation, height: 2.78 }] });
  // walk up to the edge first (the press then comes with the run-up, as a real jump would)
  const toward = (w: WalkWorld, jump: boolean) => {
    const run = ticks(w, stand(w, -1.5, 5), 400, EAST);
    return [...run, ...ticks(w, run.at(-1)!, 500, { ...EAST, jump })];
  };
  const low = at(0.4);
  assert.equal(toward(low, false).at(-1)!.walker.x < 0, true, 'walking cannot climb 40 cm');
  const hop = toward(low, true);
  const end = hop.at(-1)!;
  assert.equal(end.air, false);
  assert.equal(end.walker.h, 0.4);
  assert.equal(end.feet, 0.4);
  assert.ok(end.walker.x > 0, 'on the raised floor');
  const high = toward(at(0.8), true);
  assert.ok(high.at(-1)!.walker.x < 0, '80 cm is out of reach');
  assert.ok(high.every((b) => b.walker.h === 0));
});

test('a jump on the front steps lands back on the step under the feet', () => {
  const shell = [
    wall('n', 0, 0, 6, 0),
    wall('e', 6, 0, 6, 4),
    wall('s', 6, 4, 0, 4),
    wall('w', 0, 4, 0, 0),
  ];
  const w = world({
    levels: [{ id: 'L0', name: 'Ground', elevation: 1, height: 2.78 }],
    building: { type: 'house', entry: 'stairs' },
    rooms: [room('r', 0, 0, 6, 4)],
    walls: shell,
    openings: [opening('d', 's')],
  });
  const north: Drive = { ...IDLE, intent: { forward: 1, strafe: 0, sprint: false }, yaw: 0 };
  let b = stand(w, 3, 7.5);
  while (b.walker.ramp === null) b = ticks(w, b, 1, north)[0];
  const onSteps = ticks(w, b, 120, north).at(-1)!;
  assert.ok(onSteps.walker.ramp !== null && onSteps.walker.h > 0.1, 'climbing the steps');
  const path = ticks(w, onSteps, 300, { ...north, jump: true });
  assert.ok(
    path.some((p) => p.air && p.feet > p.walker.h + 0.15), // the treads rise 0.67 m per metre run: the jump clears them by less than a standing one
    'left the step',
  );
  const end = path.at(-1)!;
  assert.equal(end.air, false);
  assert.equal(end.feet, end.walker.h, 'landed on the floor under the feet');
  assert.ok(end.walker.h > onSteps.walker.h - 0.001, 'still climbing: the steps keep their height');
});

test('a jump pressed just after the floor falls away still works (coyote time), a later one does not', () => {
  const w = world();
  const falling = (coyote: number): Body => ({
    ...stand(w, 5, 5),
    air: true,
    feet: 0.3,
    vz: -0.2,
    coyote,
  });
  assert.ok(ticks(w, falling(COYOTE_S), 1, press)[0].vz > 2, 'within the window: a jump');
  assert.ok(ticks(w, falling(0), 1, press)[0].vz < 0, 'after it: nothing');
  const gone = ticks(w, falling(COYOTE_S), 60, IDLE)[0];
  assert.ok(gone.coyote < COYOTE_S, 'the window runs down while falling');
});

test('a press just before touching down is remembered and jumps on landing (buffer), an early one is not', () => {
  const w = world();
  const prior = (): Body => ({ ...stand(w, 5, 5), air: true, feet: 0.05, vz: -1, buffer: 0 });
  const near0 = prior();
  const buffered = ticks(w, near0, 40, press);
  const landedAt = buffered.findIndex((b) => !b.air || b.vz > 0.5);
  assert.ok(
    buffered.slice(landedAt).some((b) => b.air && b.vz > 2),
    'jumped again on landing',
  );
  // pressed when the landing is much more than BUFFER_S away: forgotten
  const high: Body = { ...near0, feet: 1.5, vz: 0 };
  const early = ticks(w, high, Math.ceil(1 / TICK), press);
  const touched = early.findIndex((b) => !b.air);
  assert.ok(touched > Math.ceil(BUFFER_S / TICK));
  assert.ok(
    early.slice(touched).every((b) => !b.air),
    'no jump after landing',
  );
});

test('a press while jumping is not allowed (lift ride, ladder): canJump false ignores it', () => {
  const w = world();
  const path = ticks(w, stand(w, 5, 5), 30, { ...press, canJump: false });
  assert.ok(path.every((b) => !b.air));
});

test('landing speed grows with the fall height', () => {
  const w = world();
  const drop = (feet: number) => {
    const from: Body = { ...stand(w, 5, 5), air: true, feet, vz: 0 };
    return ticks(w, from, 400, IDLE).find((b) => !b.air)!.impact;
  };
  assert.ok(drop(1.2) > drop(0.3));
  near(drop(0.3), Math.sqrt(2 * GRAVITY * 0.3), 0.15);
});

test('standing still on the floor costs nothing: the body is returned as it is', () => {
  const w = world();
  const b = stand(w, 5, 5);
  assert.deepEqual(stepBody(w, b, IDLE, TICK), b);
});

test('a storey ceiling is its wall height; stepWalker lets airborne feet over a ledge a walker cannot climb', () => {
  const levels = [
    { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
    { id: 'L1', name: 'Up', elevation: 2.78, height: 2.4 },
  ];
  const w = world({
    levels,
    rooms: [room('a', 0, 0, 10, 10), { ...room('b', 0, 0, 10, 10), level: 'L1' }],
  });
  near(ceilingOf(w, 'L0'), 2.58, 1e-9);
  near(ceilingOf(w, 'L1'), 2.78 + 2.2, 1e-9);
  assert.equal(ceilingOf(w, 'nope'), Infinity);

  const ledge = world({ levels: [{ id: 'L0', name: 'Ground', elevation: 0.4, height: 2.78 }] });
  const from = standAt(ledge, 'L0', -1, 5)!;
  assert.ok(stepWalker(ledge, from, 2, 0).x < 0, 'on foot a 40 cm ledge is a wall');
  assert.equal(stepWalker(ledge, from, 2, 0, 0.1).x < 0, true, 'feet at 10 cm: still a wall');
  assert.equal(stepWalker(ledge, from, 2, 0, 0.4).h, 0.4, 'feet at 40 cm: over it');
});
