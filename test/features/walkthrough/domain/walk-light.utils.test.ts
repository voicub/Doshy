import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Color } from 'three';
import { makeLook, blendLook } from '@/features/scene3d/domain/look.utils';
import {
  ADAPT_RATE,
  OUTDOOR_SHARE,
  PROFILES,
  WALK_LIGHTING_DEFAULT,
  WALK_LIGHTING_MODES,
  adaptRoom,
  applyWalkLook,
  asWalkLighting,
  indoorAt,
  stepRig,
  type WalkRig,
} from '@/features/walkthrough/domain/walk-light.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

const rig = (over: Partial<WalkRig> = {}): WalkRig => ({
  on: true,
  mode: 'cozy',
  room: 1,
  amount: 1,
  ...over,
});
const look = (daylight: number) => blendLook(daylight, makeLook());
const luma = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const room = (id: string, x: number, extra: Partial<Room> = {}): Room => ({
  id,
  name: id,
  x,
  y: 0,
  w: 4,
  h: 4,
  color: '#fff',
  floor: 'wood',
  ...extra,
});
const plan = (rooms: Room[]): Plan => ({ walls: [], openings: [], rooms, items: [] });

test('the mode is cozy by default and junk falls back to it', () => {
  assert.equal(WALK_LIGHTING_DEFAULT, 'cozy');
  assert.deepEqual([...WALK_LIGHTING_MODES], ['natural', 'bright', 'cozy']);
  assert.equal(asWalkLighting('bright'), 'bright');
  assert.equal(asWalkLighting('disco'), 'cozy');
  assert.equal(asWalkLighting(undefined), 'cozy');
});

test('outside a walk, or with nothing in force, the look is not touched', () => {
  const was = look(0);
  for (const r of [rig({ on: false }), rig({ amount: 0 })]) {
    const L = look(0);
    applyWalkLook(L, r, 0);
    assert.deepEqual(L, was);
  }
});

test('a room at night is lifted: more hemisphere and side light, a warmer and lighter fill, a gentler grade, never darker', () => {
  for (const mode of WALK_LIGHTING_MODES) {
    const was = look(0);
    const L = look(0);
    applyWalkLook(L, rig({ mode }), 0);
    assert.ok(L.hemiI > was.hemiI + 0.5, `${mode}: hemisphere ${was.hemiI} -> ${L.hemiI}`);
    assert.ok(L.fillI > was.fillI);
    assert.ok(luma(L.hemiGround) > luma(was.hemiGround), `${mode}: the ground bounce is not black`);
    assert.ok(L.contrast < was.contrast, `${mode}: shadows are not crushed`);
    assert.ok(L.shadowLift[2] > was.shadowLift[2]);
    assert.ok(L.saturation >= was.saturation);
  }
});

test('the lift is bigger at night than by day, and Bright lifts more than Natural', () => {
  const lift = (mode: WalkRig['mode'], daylight: number) => {
    const L = look(daylight);
    const before = L.hemiI;
    applyWalkLook(L, rig({ mode }), daylight);
    return L.hemiI - before;
  };
  for (const mode of WALK_LIGHTING_MODES) assert.ok(lift(mode, 0) > lift(mode, 1), mode);
  assert.ok(lift('bright', 0) > lift('natural', 0));
  assert.ok(lift('bright', 1) > lift('natural', 1));
  assert.ok(PROFILES.cozy.warm > PROFILES.natural.warm, 'cozy is the warmest');
});

test('out of doors the rig keeps only its outdoor share, and the amount scales it all', () => {
  const lift = (r: WalkRig) => {
    const L = look(0);
    const before = L.hemiI;
    applyWalkLook(L, r, 0);
    return L.hemiI - before;
  };
  const inside = lift(rig());
  near(lift(rig({ room: 0 })), inside * OUTDOOR_SHARE, 1e-9);
  near(lift(rig({ amount: 0.5 })), inside * 0.5, 1e-9);
  assert.ok(lift(rig({ room: 0.5 })) > lift(rig({ room: 0 })) && lift(rig({ room: 0.5 })) < inside);
});

test('the eye settles between rooms at the same pace at any frame rate, and Eco takes the value at once', () => {
  const run = (fps: number) => {
    let r = 1;
    for (let i = 0; i < fps * 0.5; i++) r = adaptRoom(r, false, 1 / fps, false);
    return r;
  };
  near(run(30), run(144), 1e-9);
  near(run(60), Math.exp(-ADAPT_RATE * 0.5), 1e-6);
  assert.equal(adaptRoom(1, false, 1 / 60, true), 0);
  assert.equal(adaptRoom(0.001, false, 1 / 60, false), 0, 'snaps to the end instead of crawling');
  assert.equal(adaptRoom(0.2, true, 0, false), 0.2, 'no time, no change');
});

test('stepping the rig writes the walker state and says whether another frame is needed', () => {
  const r = rig({ on: false, mode: 'cozy', room: 1, amount: 0 });
  const step = { mode: 'bright' as const, amount: 0.4, inside: true, dt: 1 / 60, snap: false };

  assert.equal(stepRig(r, step), true, 'switched on and a new mode: a frame to show it');
  assert.deepEqual(r, { on: true, mode: 'bright', room: 1, amount: 0.4 });
  assert.equal(stepRig(r, step), false, 'nothing left to settle');
  assert.equal(stepRig(r, { ...step, inside: false }), true, 'walking out settles over frames');
  assert.ok(r.room < 1 && r.room > 0);
  assert.equal(stepRig(r, { ...step, inside: false, snap: true }), false);
  assert.equal(r.room, 0);
});

test('a walker is indoors in a room that has a roof and out of doors on a terrace, a lawn or beyond any room', () => {
  const p = plan([
    room('Living', 0),
    room('Terrace', 5, { floor: 'deck' }),
    room('Lawn', 10, { floor: 'grass' }),
    room('Balcony', 15),
  ]);
  assert.equal(indoorAt(p, 'L0', 2, 2), true);
  assert.equal(indoorAt(p, 'L0', 7, 2), false, 'a deck is open air');
  assert.equal(indoorAt(p, 'L0', 12, 2), false, 'a lawn is open air');
  assert.equal(indoorAt(p, 'L0', 17, 2), false, 'a balcony is open air by its name');
  assert.equal(indoorAt(p, 'L0', 30, 30), false, 'the garden');
});

function near(a: number, b: number, eps: number) {
  assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
}
