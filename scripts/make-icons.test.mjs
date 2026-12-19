import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { png, render, shapes, svg } from './make-icons.mjs';

/** The farthest any part of a shape reaches from the middle of the 512 canvas. */
function reach(s) {
  if (s.ring) return s.ring.r + s.ring.w / 2;
  if (s.diamond) return Math.hypot(s.diamond.c[0] - 256, s.diamond.c[1] - 256) + s.diamond.r;
  return Math.max(...s.pts.map(([x, y]) => Math.hypot(x - 256, y - 256))) + s.w / 2;
}

test('the maskable mark stays inside the 80 percent safe zone, the plain one inside the canvas', () => {
  assert.ok(Math.max(...shapes(0.78).map(reach)) <= 512 * 0.4);
  assert.ok(Math.max(...shapes(1).map(reach)) <= 256);
});

test('a PNG has the signature, the size asked for and as many rows as pixels', () => {
  const buf = png(5, 3, render(5, 3, 1));
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buf.readUInt32BE(16), 5);
  assert.equal(buf.readUInt32BE(20), 3);
  const idat = buf.subarray(buf.indexOf('IDAT') + 4, buf.indexOf('IEND') - 8);
  assert.equal(inflateSync(idat).length, 3 * (5 * 3 + 1));
});

test('the same shapes give the same picture twice, and the SVG draws every shape', () => {
  assert.ok(render(16, 16, 1).equals(render(16, 16, 1)));
  const drawn = svg().match(/<(circle|path)\b/g)?.length ?? 0;
  assert.equal(drawn, shapes(1).length);
});
