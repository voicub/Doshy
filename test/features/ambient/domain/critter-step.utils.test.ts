import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { BEHAVIOUR } from '@/features/ambient/domain/critter-behaviour.constants';
import {
  initState,
  standable,
  stepCritter,
  type Box,
  type Cfg,
  type CritterState,
  type Place,
} from '@/features/ambient/domain/critter-step.utils';
import { hashStr } from '@/core/utils/math-util.utils';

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

test('a roaming animal never leaves its radius and never walks into a wall or furniture', () => {
  const r = 1.5;
  const place = open({ boxes: [box(0.9, 0.2, 0.05, 1.2), box(-0.6, -0.8, 0.4, 0.3, 0.5)] });
  const s = initState('dog-1');
  const c = cfgFor(r);
  let walked = 0;
  let last = { x: 0, z: 0 };
  run(s, c, place, 600, false, (st) => {
    assert.ok(
      Math.hypot(st.x, st.z) <= r + 0.02,
      `left the circle at ${st.x.toFixed(2)},${st.z.toFixed(2)}`,
    );
    assert.ok(
      standable(place, r, 0, st.x, st.z),
      `inside an obstacle at ${st.x.toFixed(2)},${st.z.toFixed(2)}`,
    );
    walked += Math.hypot(st.x - last.x, st.z - last.z);
    last = { x: st.x, z: st.z };
  });
  assert.ok(walked > 20, `it barely moved (${walked.toFixed(1)} m in ten minutes)`);
});

test('it stays inside its pen, and in its room when indoors, and out of rooms when outdoors', () => {
  const pen = box(0, 0, 0.8, 0.5);
  const s1 = initState('hen-pen');
  const c1 = { ...cfgFor(3), b: BEHAVIOUR.fowl };
  run(s1, c1, open({ pen }), 400, false, (st) =>
    assert.ok(Math.abs(st.x) <= 0.8 && Math.abs(st.z) <= 0.5, 'left the pen'),
  );
  const room = box(0.5, 0, 1.5, 1.2);
  const s2 = initState('indoor');
  run(s2, cfgFor(3), open({ rooms: [room], indoor: true }), 400, false, (st) =>
    assert.ok(Math.abs(st.x - 0.5) <= 1.5 && Math.abs(st.z) <= 1.2, 'left the room'),
  );
  const s3 = initState('outdoor');
  run(s3, cfgFor(3), open({ rooms: [box(0, 2.2, 3, 1.2)] }), 400, false, (st) =>
    assert.ok(st.z < 1.1, 'walked into the house'),
  );
});

test('the same id walks the same way, different ids do not', () => {
  const place = open({ boxes: [box(0.7, 0, 0.1, 0.6)] });
  const trace = (id: string) => {
    const s = initState(id);
    const pts: number[] = [];
    run(s, cfgFor(2), place, 90, false, (st) =>
      pts.push(Math.round(st.x * 1000), Math.round(st.z * 1000)),
    );
    return pts.join(',');
  };
  assert.equal(trace('same'), trace('same'));
  assert.notEqual(trace('one'), trace('two'));
  assert.equal(hashStr('abc'), hashStr('abc'));
  assert.notEqual(hashStr('abc'), hashStr('abd'));
});

test('without a wander radius (or a place) it never moves, but it idles and forages in place', () => {
  const s = initState('still');
  const moods = new Set<string>();
  run(s, cfgFor(0), null, 200, false, (st) => {
    assert.equal(st.x, 0);
    assert.equal(st.z, 0);
    assert.notEqual(st.mood, 'walk');
    moods.add(st.mood);
  });
  assert.ok(moods.has('idle') && moods.has('forage'), [...moods].join());
});

test('a chosen pose is held when it stays put, and a different pose is held after a change', () => {
  const s = initState('pose');
  run(s, cfgFor(0, { pose: 'sit' }), null, 5);
  assert.ok(s.sit > 0.97 && s.lie < 0.03);
  run(s, cfgFor(0, { pose: 'lie' }), null, 5);
  assert.ok(s.lie > 0.97 && s.sit < 0.03);
  run(s, cfgFor(0, { pose: 'stand' }), null, 5);
  assert.ok(s.lie < 0.03 && s.sit < 0.03);
});

test('at night a roaming animal goes to its shelter and sleeps there; at dawn it gets up', () => {
  const kennel = { x: 1, z: -0.5, r: 0.4 };
  const place = open({ shelters: [kennel], spots: [kennel], boxes: [box(1, -0.5, 0.4, 0.5)] });
  const s = initState('sleepy');
  const c = cfgFor(2);
  run(s, c, place, 30, true);
  assert.equal(s.mood, 'sleep');
  assert.ok(s.lie > 0.95, 'lying down');
  assert.ok(
    Math.hypot(s.x - kennel.x, s.z - kennel.z) < kennel.r + spec.r + 0.6,
    `slept ${Math.hypot(s.x - kennel.x, s.z - kennel.z).toFixed(2)} m from the kennel`,
  );
  const at = { x: s.x, z: s.z };
  run(s, c, place, 20, true);
  assert.deepEqual({ x: s.x, z: s.z }, at, 'stays asleep');
  run(s, c, place, 6, false);
  assert.notEqual(s.mood, 'sleep');
  assert.ok(s.lie < 0.5, 'standing up');
});

test('it stops near a house or bowl it likes, not only at random spots', () => {
  const bowl = { x: 1.2, z: 0.6, r: 0.15 };
  const s = initState('bowl');
  let near = 0;
  run(s, cfgFor(2), open({ spots: [bowl] }), 600, false, (st) => {
    if (st.mood !== 'walk' && Math.hypot(st.x - bowl.x, st.z - bowl.z) < bowl.r + spec.r + 0.5)
      near++;
  });
  assert.ok(near > 30, `rarely by the bowl (${near} frames)`);
});

test('chickens drift towards their flock', () => {
  const flock = { x: 1.2, z: 0 };
  const c = { ...cfgFor(2), b: BEHAVIOUR.fowl };
  let sum = 0;
  let n = 0;
  for (const id of ['a', 'b', 'c', 'd']) {
    const s = initState(id);
    run(s, c, open({ flock }), 300, false, (st) => {
      sum += st.x;
      n++;
    });
  }
  assert.ok(sum / n > 0.25, `mean x ${(sum / n).toFixed(2)}`);
});
