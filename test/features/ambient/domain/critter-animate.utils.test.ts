import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { BEHAVIOUR } from '@/features/ambient/domain/critter-behaviour.constants';
import {
  BODY_N,
  BONE_N,
  O_BREATH,
  O_RX,
  O_Y,
  animate,
  outSize,
} from '@/features/ambient/domain/critter-animate.utils';
import {
  initState,
  stepCritter,
  type Box,
  type Cfg,
  type CritterState,
  type Place,
} from '@/features/ambient/domain/critter-step.utils';

const dog = CATALOG.an_dog_labrador;
const spec = dog.critter!;
const cfgFor = (radius: number, over: Partial<Cfg> = {}): Cfg => ({
  b: BEHAVIOUR.dog,
  spec,
  radius,
  speed: 1,
  pose: 'stand',
  ...over,
});
const box = (x: number, z: number, hx: number, hz: number, ang = 0): Box => ({
  x,
  z,
  hx,
  hz,
  c: Math.cos(ang),
  s: Math.sin(ang),
});
const open = (over: Partial<Place> = {}): Place => ({
  boxes: [],
  rooms: [],
  indoor: false,
  spots: [],
  shelters: [],
  ...over,
});
const DT = 1 / 30;

/** Run an animal for `seconds`, calling `each` every step. */
function run(
  s: CritterState,
  c: Cfg,
  p: Place | null,
  seconds: number,
  night = false,
  each?: (s: CritterState) => void,
) {
  for (let i = 0; i < seconds / DT; i++) {
    stepCritter(s, c, p, night, DT);
    each?.(s);
  }
}

test('it walks on legs that swing, in diagonal pairs, and bobs; it breathes when still', () => {
  const s = initState('legs');
  const out = new Float32Array(outSize(spec));
  const c = cfgFor(2);
  const idx = (role: string) => spec.bones.findIndex((b) => b.role === role);
  let swing = 0;
  s.mood = 'walk'; // set off straight ahead
  s.tx = 0;
  s.tz = 1.8;
  s.left = 99;
  run(s, c, open(), 2, false, (st) => {
    if (st.mood !== 'walk' || st.walk < 0.9) return;
    animate(spec, c, st, 5, out, false);
    const a = out[BODY_N + idx('legFL') * BONE_N];
    const d = out[BODY_N + idx('legBR') * BONE_N];
    const o = out[BODY_N + idx('legFR') * BONE_N];
    assert.ok(Math.abs(a - d) < 1e-5 && Math.abs(a + o) < 1e-5, 'diagonal pairs move together');
    swing = Math.max(swing, Math.abs(a));
  });
  assert.ok(swing > 0.3, `legs barely swing (${swing})`);
  const still = initState('breath');
  animate(spec, c, still, 1, out, false);
  const b1 = out[O_BREATH];
  animate(spec, c, still, 1.6, out, false);
  assert.notEqual(b1, out[O_BREATH]);
  assert.ok(Math.abs(out[O_BREATH] - 1) < 0.03);
});

test('sitting tilts the body back and sinks the haunches; lying sinks further; legs fold', () => {
  const out = new Float32Array(outSize(spec));
  const s = initState('sit');
  animate(spec, cfgFor(0), s, 0, out, true);
  assert.equal(out[O_RX], -0);
  assert.equal(out[O_Y], 0);
  s.sit = 1;
  animate(spec, cfgFor(0), s, 0, out, true);
  assert.ok(out[O_RX] < -0.4, 'front rises');
  const [hy, hz] = spec.hip;
  const hipY = out[O_Y] + hy * Math.cos(out[O_RX]) - hz * Math.sin(out[O_RX]); // where the tilt pivot ends up
  assert.ok(Math.abs(hipY - (hy - spec.sitDrop)) < 1e-4 && spec.sitDrop > 0.1, 'haunches sink');
  const hind = BODY_N + spec.bones.findIndex((b) => b.role === 'legBL') * BONE_N;
  assert.ok(out[hind + 3] < 0.8, 'hind legs shortened');
  s.sit = 0;
  s.lie = 1;
  animate(spec, cfgFor(0), s, 0, out, true);
  assert.ok(out[O_Y] < -0.15 && Math.abs(out[O_RX]) < 1e-6);
  const hen = CATALOG.an_hen.critter!;
  const out2 = new Float32Array(outSize(hen));
  const h = initState('hen');
  h.sit = 1;
  animate(
    hen,
    { b: BEHAVIOUR.fowl, spec: hen, radius: 0, speed: 1, pose: 'sit' },
    h,
    0,
    out2,
    true,
  );
  assert.ok(out2[O_Y] < -0.05, 'a sitting hen sinks onto her legs');
});

test('reduced motion: only the pose, nothing else moves', () => {
  const out = new Float32Array(outSize(spec));
  const s = initState('calm');
  s.mood = 'forage';
  s.walk = 1;
  s.phase = 1;
  const c = cfgFor(2);
  animate(spec, c, s, 3.7, out, true);
  assert.equal(out[O_BREATH], 1);
  for (let i = 0; i < spec.bones.length; i++) {
    const o = BODY_N + i * BONE_N;
    if (!spec.bones[i].role.startsWith('leg'))
      assert.deepEqual(
        [out[o] + 0, out[o + 1] + 0, out[o + 2] + 0, out[o + 3]],
        [0, 0, 0, 1],
        spec.bones[i].role,
      );
    else assert.equal(out[o], 0, 'legs do not swing');
  }
});

test('thirty animals cost well under a millisecond a frame', () => {
  const place = open({
    boxes: [box(0.9, 0.2, 0.05, 1.2), box(-0.6, -0.8, 0.4, 0.3, 0.5)],
    spots: [{ x: 1, z: 1, r: 0.3 }],
  });
  const names = Object.keys(CATALOG)
    .filter((k) => CATALOG[k].critter)
    .slice(0, 30);
  const crowd = names.map((k, i) => ({ s: initState(`id${i}`), sp: CATALOG[k].critter!, k }));
  const outs = crowd.map((a) => new Float32Array(outSize(a.sp)));
  const cs = crowd.map((a) => ({
    b: BEHAVIOUR[a.sp.kind],
    spec: a.sp,
    radius: 1.5,
    speed: 1,
    pose: 'stand' as const,
  }));
  // Fastest of several batches: machine load only ever adds time, so the minimum is the cost of the code itself.
  const frames = 100;
  let best = Infinity;
  for (let batch = 0; batch < 7; batch++) {
    const t0 = performance.now();
    for (let f = 0; f < frames; f++)
      for (let i = 0; i < crowd.length; i++) {
        stepCritter(crowd[i].s, cs[i], place, false, DT);
        animate(crowd[i].sp, cs[i], crowd[i].s, f * DT, outs[i], false);
      }
    best = Math.min(best, (performance.now() - t0) / frames);
  }
  assert.ok(best < 0.6, `${best.toFixed(3)} ms per frame for ${crowd.length} animals`);
});
