import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  edgeJob,
  findEdgeLines,
  snapToEdges,
  type EdgeLine,
} from '@/features/trace/domain/trace-edges.utils';
import type { TracePixels } from '@/features/trace/domain/trace-import.model';

const page = (w: number, h: number, paper = 255): TracePixels => ({
  data: new Uint8ClampedArray(w * h * 4).fill(paper),
  w,
  h,
});
const lcg = (seed: number) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
/** Paint every pixel for which `inside(x, y)` holds, black. */
const paint = (img: TracePixels, inside: (x: number, y: number) => boolean, v = 0) => {
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (inside(x, y)) img.data.set([v, v, v, 255], (y * img.w + x) * 4);
};
const box = (x0: number, y0: number, x1: number, y1: number) => (x: number, y: number) =>
  x >= x0 && x < x1 && y >= y0 && y < y1;
/** A stroke `thick` pixels wide along a segment (distance of the pixel centre to it). */
const stroke =
  (ax: number, ay: number, bx: number, by: number, thick = 4) =>
  (x: number, y: number) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(
      0,
      Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / (dx * dx + dy * dy)),
    );
    return Math.hypot(x + 0.5 - ax - t * dx, y + 0.5 - ay - t * dy) <= thick / 2;
  };
const noisy = (img: TracePixels, amount: number, seed = 7) => {
  const rnd = lcg(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.max(0, Math.min(255, img.data[i] + (rnd() - 0.5) * amount));
    img.data.set([v, v, v], i);
  }
};

const len = (l: EdgeLine) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
const angle = (l: EdgeLine) =>
  ((((Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180) / Math.PI) % 180) + 180) % 180;
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const level = (l: EdgeLine, y: number, tol = 2.5) => near(l.y1, y, tol) && near(l.y2, y, tol);
const upright = (l: EdgeLine, x: number, tol = 2.5) => near(l.x1, x, tol) && near(l.x2, x, tol);

/** A room of 4 px walls (centre lines x 100..400, y 100..300) with a door gap in the left wall (y 170..220) and a 30 degree wall outside it. */
const flat = (withNoise = true): TracePixels => {
  const img = page(700, 450);
  paint(img, box(98, 98, 402, 102)); // top
  paint(img, box(98, 298, 402, 302)); // bottom
  paint(img, box(398, 98, 402, 302)); // right
  paint(img, box(98, 98, 102, 170)); // left, above the door
  paint(img, box(98, 220, 102, 302)); // left, below the door
  paint(
    img,
    stroke(450, 100, 450 + 200 * Math.cos(Math.PI / 6), 100 + 200 * Math.sin(Math.PI / 6)),
  );
  if (withNoise) noisy(img, 20);
  return img;
};

test('finds the four walls of a room within 2 pixels', () => {
  const lines = findEdgeLines(flat());
  assert.ok(
    lines.some((l) => level(l, 100, 2.1) && len(l) > 280),
    'top',
  );
  assert.ok(
    lines.some((l) => level(l, 300, 2.1) && len(l) > 280),
    'bottom',
  );
  assert.ok(
    lines.some((l) => upright(l, 400, 2.1) && len(l) > 190),
    'right',
  );
  assert.ok(
    lines.some((l) => upright(l, 100, 2.1) && len(l) > 60),
    'left',
  );
});

test('keeps the door gap a gap', () => {
  const left = findEdgeLines(flat()).filter((l) => upright(l, 100, 3));
  assert.ok(left.length >= 2, 'the wall is two pieces');
  for (const l of left) {
    const [lo, hi] = [Math.min(l.y1, l.y2), Math.max(l.y1, l.y2)];
    assert.ok(hi <= 175 || lo >= 215, `a piece crosses the door: ${lo}..${hi}`);
  }
});

test('finds a diagonal wall at its angle, within 2 degrees', () => {
  const diagonal = findEdgeLines(flat()).filter((l) => len(l) > 150 && near(angle(l), 30, 2));
  assert.ok(diagonal.length >= 1);
});

test('level and upright lines are exactly level and upright', () => {
  for (const l of findEdgeLines(flat()).filter((l) => len(l) > 150 && !near(angle(l), 30, 5))) {
    assert.ok(l.y1 === l.y2 || l.x1 === l.x2, `${l.x1},${l.y1} ${l.x2},${l.y2}`);
  }
});

test('lines come strongest first and never more than asked for', () => {
  const lines = findEdgeLines(flat(), { maxLines: 3 });
  assert.equal(lines.length, 3);
  assert.ok(lines[0].strength >= lines[1].strength && lines[1].strength >= lines[2].strength);
});

test('a short mark is left out until the minimum length allows it', () => {
  const img = page(600, 400);
  paint(img, box(100, 200, 140, 204)); // 40 px: 6.7 percent of the long side
  assert.equal(findEdgeLines(img, { minLengthFrac: 0.1 }).length, 0);
  assert.ok(findEdgeLines(img, { minLengthFrac: 0.05 }).length >= 1);
});

test('a blank page, a faint page and a see-through page give nothing', () => {
  assert.deepEqual(findEdgeLines(page(500, 300)), []);
  const faint = page(500, 300);
  paint(faint, box(50, 100, 450, 104), 245); // 10 grey levels: a smudge, not a wall
  assert.deepEqual(findEdgeLines(faint), []);
  const clear = { data: new Uint8ClampedArray(500 * 300 * 4), w: 500, h: 300 };
  assert.deepEqual(findEdgeLines(clear), []);
  const light = page(500, 300);
  noisy(light, 6);
  assert.deepEqual(findEdgeLines(light), []);
});

test('a page of pure noise gives next to no lines', () => {
  const img = page(600, 400, 128);
  noisy(img, 255, 3);
  assert.ok(findEdgeLines(img).length <= 2);
});

test('bad input gives nothing and never throws', () => {
  assert.deepEqual(findEdgeLines({ data: new Uint8ClampedArray(0), w: 0, h: 0 }), []);
  assert.deepEqual(findEdgeLines({ data: new Uint8ClampedArray(16), w: 100, h: 100 }), []);
  assert.deepEqual(findEdgeLines({ data: new Uint8ClampedArray(100), w: 2, h: 2 }), []);
  assert.deepEqual(findEdgeLines({ data: new Uint8ClampedArray(100), w: 1.5, h: 2 }), []);
  assert.deepEqual(findEdgeLines({ data: new Uint8ClampedArray(4 * 4000 * 2), w: 4000, h: 2 }), []);
});

test('a large picture is looked at in slices and finishes, with lines in full-size pixels', () => {
  const img = page(2000, 1500);
  paint(img, box(200, 300, 1800, 308)); // 8 px at full size
  paint(img, box(200, 1200, 1800, 1208));
  paint(img, box(200, 300, 208, 1208));
  paint(img, box(1792, 300, 1800, 1208));
  noisy(img, 16);
  const job = edgeJob(img);
  let [steps, last] = [0, 0];
  while (!job.done) {
    job.step();
    steps++;
    assert.ok(job.progress >= last && job.progress <= 1);
    last = job.progress;
  }
  assert.ok(steps > 5);
  assert.equal(job.progress, 1);
  const lines = job.result();
  assert.ok(lines.some((l) => level(l, 304, 5) && len(l) > 1400));
  assert.ok(lines.some((l) => upright(l, 1796, 5) && len(l) > 800));
  assert.ok(lines.every((l) => Math.max(l.x1, l.x2) <= 2000 && Math.max(l.y1, l.y2) <= 1500));
});

test('a 1500 x 1000 plan finishes', () => {
  const img = flat(false);
  const big = page(1500, 1000);
  paint(big, box(100, 100, 1400, 108));
  paint(big, box(100, 900, 1400, 908));
  noisy(big, 10);
  assert.ok(findEdgeLines(big).length >= 2);
  assert.ok(findEdgeLines(img).length >= 4);
});

const H: EdgeLine = { x1: 0, y1: 100, x2: 200, y2: 100, strength: 1 };
const V: EdgeLine = { x1: 100, y1: 0, x2: 100, y2: 200, strength: 1 };

test('snaps to a corner where two lines cross', () => {
  assert.deepEqual(snapToEdges({ x: 95, y: 104 }, [H, V], 10), {
    pt: { x: 100, y: 100 },
    kind: 'corner',
  });
});

test('snaps to the nearest point of one line when no corner is near', () => {
  assert.deepEqual(snapToEdges({ x: 30, y: 105 }, [H, V], 10), {
    pt: { x: 30, y: 100 },
    kind: 'line',
  });
});

test('snaps onto a line a little beyond its end, not far beyond', () => {
  assert.deepEqual(snapToEdges({ x: 204, y: 103 }, [H], 10), {
    pt: { x: 204, y: 100 },
    kind: 'line',
  });
  assert.equal(snapToEdges({ x: 230, y: 100 }, [H], 10), null);
});

test('a corner past the ends of the lines is not a corner', () => {
  const short: EdgeLine = { x1: 0, y1: 100, x2: 50, y2: 100, strength: 1 };
  const nearV: EdgeLine = { x1: 100, y1: 0, x2: 100, y2: 60, strength: 1 };
  const got = snapToEdges({ x: 98, y: 98 }, [short, nearV], 5);
  assert.equal(got, null);
});

test('is null with nothing within reach, no lines, or a line of no length', () => {
  assert.equal(snapToEdges({ x: 50, y: 150 }, [H, V], 10), null);
  assert.equal(snapToEdges({ x: 1, y: 1 }, [], 10), null);
  assert.equal(
    snapToEdges({ x: 1, y: 1 }, [{ x1: 1, y1: 1, x2: 1, y2: 1, strength: 1 }], 10),
    null,
  );
});

test('two parallel lines never make a corner; the nearer one wins', () => {
  const H2: EdgeLine = { x1: 0, y1: 106, x2: 200, y2: 106, strength: 1 };
  assert.deepEqual(snapToEdges({ x: 50, y: 104 }, [H, H2], 10), {
    pt: { x: 50, y: 106 },
    kind: 'line',
  });
});

test('crosses at any angle', () => {
  const d: EdgeLine = { x1: 0, y1: 0, x2: 200, y2: 200, strength: 1 };
  const got = snapToEdges({ x: 98, y: 103 }, [H, d], 10);
  assert.equal(got?.kind, 'corner');
  assert.ok(near(got?.pt.x ?? 0, 100, 1e-9) && near(got?.pt.y ?? 0, 100, 1e-9));
});
