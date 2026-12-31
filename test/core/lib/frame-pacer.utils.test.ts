import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  FPS30_MS,
  PACE,
  createPacer,
  framePolicy,
  keepAlive,
  takeKept,
} from '@/core/lib/frame-pacer.utils';

test('every tier is paced: the heavy tiers draw at the screen rate while something moves; Detailed and Ultra follow the owner with a shadow on every frame', () => {
  assert.deepEqual(framePolicy('high', 'regular', false), {
    capMs: 0,
    ambientMs: FPS30_MS,
    unattendedMs: 66,
    shadowMs: 50,
    ownerShadowMs: 0,
  });
  assert.deepEqual(framePolicy('ultra', 'regular', false), {
    capMs: 0,
    ambientMs: FPS30_MS,
    unattendedMs: 66,
    shadowMs: 33,
    ownerShadowMs: 0,
  });
  assert.deepEqual(framePolicy('medium', 'regular', false), {
    capMs: 0,
    ambientMs: FPS30_MS,
    unattendedMs: 66,
    shadowMs: PACE.shadowMs,
    ownerShadowMs: 33,
  });
  const low = framePolicy('low', 'regular', false);
  assert.equal(low.ownerShadowMs, low.shadowMs, 'Light keeps one shadow rate');
  const eco = framePolicy('eco', 'regular', false);
  assert.equal(eco.ownerShadowMs, eco.shadowMs, 'Eco keeps one shadow rate');
});

test('a heavier tier never redraws a moving caster less often than a lighter one', () => {
  const rates = (['eco', 'low', 'medium', 'high', 'ultra'] as const).map(
    (t) => framePolicy(t, 'regular', false).shadowMs,
  );
  for (let i = 1; i < rates.length; i++) assert.ok(rates[i] <= rates[i - 1], `${rates}`);
});

test('30 fps cap: Eco always, Light on a kiosk or a small screen, never the heavy tiers', () => {
  assert.equal(framePolicy('eco', 'regular', false).capMs, FPS30_MS);
  assert.equal(framePolicy('low', 'tiny', false).capMs, FPS30_MS);
  assert.equal(framePolicy('low', 'small', false).capMs, FPS30_MS);
  assert.equal(framePolicy('low', 'regular', true).capMs, FPS30_MS);
  assert.equal(framePolicy('low', 'regular', false).capMs, 0);
  assert.equal(framePolicy('high', 'tiny', true).capMs, 0);
});

type Opts = { frameMs?: number; touchAt?: number[]; keptUntil?: number; unplannedAt?: number[] };
/** Run the pacer like the driver does: each frame asks for the delay and the next frame is due then. An input event (touch) wakes the driver: a frame within one cap interval; a scene change
 *  (unplanned) is a frame at once that this pacer did not ask for. Returns the frame start times. */
function simulate(capMs: number, totalMs: number, opts: Opts = {}) {
  const p = createPacer(capMs);
  const frameMs = opts.frameMs ?? 5;
  const events = [
    ...(opts.touchAt ?? []).map((at) => ({ at, touch: true })),
    ...(opts.unplannedAt ?? []).map((at) => ({ at, touch: false })),
  ].sort((a, b) => a.at - b.at);
  const starts: number[] = [];
  let due = 0;
  let lastStart = -Infinity;
  while (due < totalMs) {
    let at = due;
    let planned = true;
    const ev = events[0];
    if (ev && ev.at < due) {
      events.shift();
      if (ev.touch) {
        p.poke(ev.at);
        at = Math.max(ev.at, lastStart + capMs);
      } else {
        at = ev.at;
        planned = false;
      }
    }
    p.begin(at, planned, false);
    starts.push(at);
    lastStart = at;
    const end = at + frameMs;
    due = end + p.end(end, end < (opts.keptUntil ?? 0));
  }
  return starts;
}

test('a still scene draws one frame per idle heartbeat and nothing in between', () => {
  const frames = simulate(FPS30_MS, 60_000);
  assert.ok(frames.length <= 60_000 / PACE.idleMs + 2, `${frames.length} frames in a minute`);
  assert.ok(frames.length >= 60_000 / (PACE.idleMs + 10) - 2);
});

test('a frame nobody here asked for (the scene changed) starts a settle burst at the cap, then the view goes still again', () => {
  const frames = simulate(FPS30_MS, 20_000, { unplannedAt: [1000] });
  const burst = frames.filter((t) => t >= 1000 && t < 1000 + PACE.settleMs);
  const expected = PACE.settleMs / FPS30_MS;
  assert.ok(
    burst.length >= expected - 2 && burst.length <= expected + 2,
    `${burst.length} frames in the settle burst, expected about ${expected}`,
  );
  const after = frames.filter((t) => t > 1000 + PACE.settleMs + 100);
  assert.ok(
    after.length <= (20_000 - 1000 - PACE.settleMs) / PACE.idleMs + 2,
    `${after.length} frames once settled`,
  );
});

test('touch input keeps frames coming at the cap for activeMs, then the scene goes still', () => {
  const frames = simulate(FPS30_MS, 20_000, { touchAt: [1000] });
  const busy = frames.filter((t) => t >= 1000 && t < 1000 + PACE.activeMs);
  const fps = busy.length / (PACE.activeMs / 1000);
  assert.ok(fps > 25 && fps <= 31, `${fps} fps while touched`);
  const later = frames.filter((t) => t > 1000 + PACE.activeMs + 100);
  assert.ok(
    later.length <= (20_000 - 3600) / PACE.idleMs + 2,
    `${later.length} frames while still`,
  );
});

test('anything that keeps alive holds the cap; a slow frame is never delayed further', () => {
  const frames = simulate(FPS30_MS, 10_000, { keptUntil: 10_000 });
  const fps = frames.length / 10;
  assert.ok(fps > 25 && fps <= 31, `${fps}`);
  const p = createPacer(FPS30_MS);
  p.begin(0, true, false);
  assert.equal(p.end(80, true), 0, 'an 80 ms frame already used its slot');
});

test('no cap (0) draws as fast as asked while busy', () => {
  const p = createPacer(0);
  p.begin(0, true, false);
  assert.equal(p.end(7, true), 0);
});

test('shadow maps need redrawing after a scene change, while something animates and in the first frames, never for the camera alone', () => {
  const p = createPacer(FPS30_MS);
  assert.equal(p.begin(0, true, false), true, 'the first frame draws everything');
  p.end(5, false);
  assert.equal(p.begin(2000, true, false), false, 'an idle heartbeat does not');
  p.end(2005, false);
  assert.equal(p.begin(2100, false, true), false, 'the camera moved (orbit, pan, zoom)');
  p.end(2105, false);
  assert.equal(
    p.begin(2200, false, false),
    true,
    'something else changed (a door opened, a lamp switched)',
  );
  p.end(2205, false);
  assert.equal(p.begin(2233, true, false), true, 'and the easing after it is still moving');
  p.end(2238, false);
  assert.equal(p.begin(2200 + PACE.settleMs + 50, true, false), false, 'settled');
  p.end(2200 + PACE.settleMs + 55, true);
  assert.equal(
    p.begin(2200 + PACE.settleMs + 90, true, false),
    true,
    'a frame after a kept-alive one (a fan turning) redraws',
  );
});

test('keepAlive is a flag read and cleared once per frame', () => {
  assert.deepEqual({ ...takeKept() }, { alive: false, shadows: false, everyMs: 0 });
  keepAlive();
  keepAlive();
  assert.deepEqual({ ...takeKept() }, { alive: true, shadows: true, everyMs: 0 });
  assert.deepEqual({ ...takeKept() }, { alive: false, shadows: false, everyMs: 0 });
});

test('the fastest rate asked for in a frame wins, and nothing asked is the fastest', () => {
  keepAlive(true, 50);
  keepAlive(true, 200);
  assert.equal(takeKept().everyMs, 50);
  keepAlive(true, 50);
  keepAlive(); // a fan that asks for nothing
  assert.equal(takeKept().everyMs, 0);
  keepAlive(true, 200);
  assert.equal(takeKept().everyMs, 200);
  assert.equal(takeKept().everyMs, 0, 'cleared with the frame');
});

test('an animation that moves no shadow keeps frames coming but not the shadow pass', () => {
  keepAlive(false);
  keepAlive(false);
  assert.deepEqual({ ...takeKept() }, { alive: true, shadows: false, everyMs: 0 });
  keepAlive(false);
  keepAlive(); // one mover among glowing things: the shadows are due
  assert.deepEqual({ ...takeKept() }, { alive: true, shadows: true, everyMs: 0 });

  const p = createPacer(FPS30_MS);
  p.begin(0, true, false);
  assert.equal(
    p.end(5, true, false),
    FPS30_MS - 5,
    'kept alive, so the next frame is due at the cap',
  );
  assert.equal(
    p.begin(FPS30_MS, true, false),
    false,
    "a rain drop or a glow easing does not redraw the sun's shadow map",
  );
  p.end(FPS30_MS + 5, true, false);
  assert.equal(p.begin(FPS30_MS * 2, true, false), false, 'still no');
});

/** Frame start times at which the shadow map was drawn, for a scene where something that casts a shadow moves until `movesUntil` (or never stops when Infinity). */
function shadowFrames(capMs: number, totalMs: number, movesUntil: number) {
  const p = createPacer(capMs);
  const drawn: number[] = [];
  let at = 0;
  while (at < totalMs) {
    if (p.begin(at, true, false)) drawn.push(at);
    at += p.end(at + 5, at < movesUntil) + 5;
  }
  return drawn;
}

test('something that keeps moving gets the shadow redrawn at shadowMs, not at every frame', () => {
  const drawn = shadowFrames(FPS30_MS, 10_000, Infinity);
  const perSecond = drawn.length / 10;
  assert.ok(
    perSecond <= 1000 / PACE.shadowMs + 1 && perSecond >= 1000 / (PACE.shadowMs + FPS30_MS) - 1,
    `${perSecond} shadow passes a second at 30 fps`,
  );
});

test('the last move of an animation reaches the shadow map even when nothing else asks for a frame', () => {
  const drawn = shadowFrames(FPS30_MS, 10_000, 1010);
  const last = drawn[drawn.length - 1];
  assert.ok(last >= 1010 && last <= 1010 + PACE.shadowMs + FPS30_MS, `last shadow pass at ${last}`);
  assert.ok(drawn.filter((t) => t > last).length === 0, 'and then none while the scene is still');
});

test("every tier draws ambient motion slower than the owner's own touch: Eco and Light slower than 30 a second, Balanced and up at 30", () => {
  assert.ok(framePolicy('eco', 'tiny', true).ambientMs > FPS30_MS);
  assert.ok(framePolicy('low', 'small', false).ambientMs > FPS30_MS);
  assert.ok(framePolicy('low', 'regular', false).ambientMs > FPS30_MS);
  for (const t of ['medium', 'high', 'ultra'] as const)
    assert.equal(framePolicy(t, 'regular', false).ambientMs, FPS30_MS, t);
  for (const t of ['eco', 'low', 'medium', 'high', 'ultra'] as const) {
    const p = framePolicy(t, 'regular', false);
    assert.ok(p.unattendedMs >= p.ambientMs, `${t}: unattended is never faster than ambient`);
  }
  assert.ok(
    framePolicy('eco', 'regular', false).shadowMs > PACE.shadowMs,
    "Eco redraws a moving caster's shadow rarely",
  );
});

test('a fan that turns while nobody touches draws at the ambient rate; a touch brings the cap back; a finger on a panel holds it off', () => {
  const AMBIENT = 100;
  const p = createPacer(FPS30_MS, { ambientMs: AMBIENT });
  p.begin(10_000, true, false);
  assert.equal(p.end(10_005, true, false), AMBIENT - 5, 'kept alive, nobody touches');
  p.poke(10_100);
  p.begin(10_100, true, false);
  assert.ok(
    Math.abs(p.end(10_105, true, false) - (FPS30_MS - 5)) < 1e-6,
    'the owner touched the screen: the cap',
  );
  const t = 10_100 + PACE.activeMs + 50;
  p.begin(t, true, false);
  assert.equal(p.end(t + 5, true, false), AMBIENT - 5, 'and after it, ambient again');
  p.hold(t + 10);
  p.begin(t + 100, true, false);
  assert.equal(
    p.end(t + 105, true, false),
    t + 10 + PACE.holdMs - (t + 105),
    'a panel is being scrolled: the next ambient frame waits for the hold to end',
  );
  p.begin(t + 600, true, false);
  assert.equal(p.end(t + 605, true, false), AMBIENT - 5, 'hold over');
});

test("with an ambient rate a still scene is still idle and a fan's shadow map is redrawn at the tier's shadow rate", () => {
  const p = createPacer(FPS30_MS, { ambientMs: 100, shadowMs: 500 });
  p.begin(0, true, false);
  assert.equal(p.end(5, false, false), PACE.idleMs, 'nothing moves: the heartbeat');
  let drawn = 0;
  let at = 5000 + PACE.activeMs;
  const stop = at + 10_000;
  while (at < stop) {
    if (p.begin(at, true, false)) drawn++;
    at += p.end(at + 5, true) + 5;
  }
  assert.ok(drawn <= 10_000 / 500 + 2 && drawn >= 10_000 / 600, `${drawn} shadow passes in 10 s`);
});

test('the owner touching the view brings the shadow back to every frame; ambient motion alone redraws it at shadowMs', () => {
  const p = createPacer(0, { shadowMs: 100, ownerShadowMs: 0 });
  let drawn = 0;
  let at = 1000;
  p.begin(at, true, false); // first frames draw everything
  while (at < 3000) {
    at += p.end(at + 2, true) + 2; // something that casts a shadow keeps moving, nobody touches
    if (p.begin(at, true, false)) drawn++;
  }
  assert.ok(
    drawn <= 2000 / 100 + 2 && drawn >= 2000 / 110 - 2,
    `${drawn} shadow passes in 2 s of ambient motion`,
  );
  p.poke(at);
  let owned = 0;
  let frames = 0;
  const until = at + 1000;
  while (at < until) {
    at += p.end(at + 2, true) + 2;
    frames++;
    if (p.begin(at, true, false)) owned++;
  }
  assert.equal(owned, frames, 'while the owner touches, every frame carries a shadow pass');
});

const near = (actual: number, expected: number, message: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} is not ${expected}`);

test('ambient motion of the film tiers draws at 30 a second, not at the screen rate', () => {
  const p = createPacer(0, { ambientMs: FPS30_MS });
  p.begin(10_000, true, false);
  near(p.end(10_004, true, false), FPS30_MS - 4, 'ambient');
  p.touch(10_100);
  p.begin(10_100, true, false);
  assert.equal(p.end(10_104, true, false), 0, 'a touch brings the screen rate back');
});

test('a mover that asks for a slower rate gets it while nobody touches, and never slows the owner down', () => {
  const p = createPacer(0, { ambientMs: FPS30_MS });
  p.begin(10_000, true, false);
  assert.equal(p.end(10_004, true, false, 50), 46, 'a light breeze at 20 a second');
  p.begin(10_050, true, false);
  near(
    p.end(10_054, true, false, 10),
    FPS30_MS - 4,
    'a faster wish cannot beat the tier ambient rate',
  );
  p.touch(10_200);
  p.begin(10_200, true, false);
  assert.equal(p.end(10_204, true, false, 50), 0, 'the owner touches: every frame');
});

test('nobody touching for five minutes slows ambient motion to the unattended rate, a touch undoes it', () => {
  const p = createPacer(0, { ambientMs: FPS30_MS, unattendedMs: 66 });
  p.touch(0);
  const late = PACE.unattendedAfterMs + PACE.activeMs + 1000;
  p.begin(late, true, false);
  assert.equal(p.end(late + 4, true, false), 66 - 4, 'attended long ago');
  p.begin(late + 100, true, false);
  assert.equal(p.end(late + 104, true, false, 200), 200 - 4, 'a slower wish is still honoured');
  p.touch(late + 200);
  const soon = late + 200 + PACE.activeMs + 100;
  p.begin(soon, true, false);
  near(p.end(soon + 4, true, false), FPS30_MS - 4, 'attended again');
  assert.ok(PACE.unattendedAfterMs >= 60_000);
});

test('a fast shadow rate cannot pull ambient frames closer than the unattended rate', () => {
  const p = createPacer(0, { ambientMs: FPS30_MS, unattendedMs: 66, shadowMs: 33 });
  p.touch(0);
  let at = PACE.unattendedAfterMs + PACE.activeMs + 1000;
  const frames: number[] = [];
  for (let i = 0; i < 20; i++) {
    p.begin(at, true, false);
    frames.push(at);
    at += 4 + p.end(at + 4, true, true);
  }
  for (let i = 1; i < frames.length; i++)
    assert.ok(frames[i] - frames[i - 1] >= 66 - 1e-6, `gap ${frames[i] - frames[i - 1]}`);
});

test('unattended, a heavy scene backs off to a share of a core, never below 5 a second', () => {
  const late = PACE.unattendedAfterMs + PACE.activeMs + 1000;
  const run = (frame: number) => {
    const p = createPacer(0, { ambientMs: FPS30_MS, unattendedMs: 66 });
    p.touch(0);
    let wait = 0;
    for (let i = 0; i < 20; i++) {
      p.begin(late + i * 1000, true, false);
      wait = p.end(late + i * 1000 + frame, true, false);
    }
    return wait + frame;
  };
  near(run(10), 66, 'a light frame keeps the tier unattended rate');
  near(run(30), 30 / PACE.unattendedDuty, 'a 30 ms frame idles at its duty share');
  near(run(70), PACE.unattendedMaxMs, 'the slowest idle is 5 a second');
});

test('a finger on a panel counts as somebody being there', () => {
  const p = createPacer(0, { ambientMs: FPS30_MS, unattendedMs: 66 });
  p.touch(0);
  const late = PACE.unattendedAfterMs + PACE.activeMs + 1000;
  p.begin(late, true, false);
  near(p.end(late + 4, true, false), 66 - 4, 'unattended');
  p.hold(late + 10);
  const later = late + PACE.holdMs + 100;
  p.begin(later, true, false);
  near(p.end(later + 4, true, false), FPS30_MS - 4, 'attended again after the finger');
});

test('unattended, the settle bursts of scene changes do not keep a heavy tier at full rate; attended they still do', () => {
  const late = PACE.unattendedAfterMs + PACE.activeMs + 1000;
  const p = createPacer(0, { ambientMs: FPS30_MS, unattendedMs: 66 });
  p.touch(0);
  p.begin(late, false, false); // a sensor changed: a frame nobody here asked for
  near(
    p.end(late + 4, true, false),
    66 - 4,
    'unattended: the unattended rate even inside a settle burst',
  );
  const q = createPacer(0, { ambientMs: FPS30_MS, unattendedMs: 66 });
  q.touch(1000);
  q.begin(2000, false, false);
  assert.equal(q.end(2004, true, false), 0, 'attended: the settle burst draws at the screen rate');
});
