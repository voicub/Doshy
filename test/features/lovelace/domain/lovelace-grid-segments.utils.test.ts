import { expect, test } from 'vitest';
import {
  capSegments,
  clipSegments,
  laneRects,
  liveSegments,
  mergeShort,
  statesPresent,
} from '@/features/lovelace/domain/lovelace-grid-segments.utils';

const MIN = 60_000;
const HOUR = 3_600_000;
const seg = (start: number, end: number, state: string) => ({ start, end, state });

test('mergeShort folds blips into the state before them', () => {
  const segs = [seg(0, 100, 'a'), seg(100, 102, 'b'), seg(102, 200, 'a'), seg(200, 300, 'c')];
  expect(mergeShort(segs, 10)).toEqual([seg(0, 200, 'a'), seg(200, 300, 'c')]);
});

test('mergeShort: a short first segment goes into the next, the live (last) one always stays', () => {
  expect(mergeShort([seg(0, 2, 'a'), seg(2, 100, 'b')], 10)).toEqual([seg(0, 100, 'b')]);
  expect(mergeShort([seg(0, 100, 'a'), seg(100, 103, 'b')], 10)).toEqual([
    seg(0, 100, 'a'),
    seg(100, 103, 'b'),
  ]);
  expect(mergeShort([seg(0, 2, 'a'), seg(2, 4, 'b'), seg(4, 100, 'c')], 10)).toEqual([
    seg(0, 100, 'c'),
  ]);
});

test('mergeShort with no threshold or one segment changes nothing and never mutates', () => {
  const segs = [seg(0, 1, 'a'), seg(1, 2, 'b'), seg(2, 3, 'a')];
  expect(mergeShort(segs, 0)).toEqual(segs);
  expect(mergeShort([seg(0, 1, 'a')], 100)).toEqual([seg(0, 1, 'a')]);
  mergeShort(segs, 10);
  expect(segs[0]).toEqual(seg(0, 1, 'a'));
  expect(mergeShort([], 10)).toEqual([]);
});

test('capSegments keeps short histories as they are', () => {
  const segs = [seg(0, 1, 'a'), seg(1, 2, 'b')];
  expect(capSegments(segs, 10)).toEqual(segs);
});

test('capSegments bins long histories into at most max segments that keep the shape', () => {
  const segs = Array.from({ length: 5000 }, (_, i) =>
    seg(i * 10, i * 10 + 10, i < 2500 ? 'a' : Math.floor(i / 50) % 2 ? 'b' : 'c'),
  );
  const out = capSegments(segs, 100);
  expect(out.length).toBeLessThanOrEqual(100);
  expect(out.length).toBeGreaterThan(40);
  expect(out.length).toBeGreaterThanOrEqual(50);
  expect(out[0].start).toBe(0);
  expect(out[out.length - 1].end).toBe(50000);
  expect(out[0].state).toBe('a');
  expect(out.filter((s) => s.state === 'a').reduce((n, s) => n + s.end - s.start, 0)).toBe(25000);
  for (let i = 1; i < out.length; i++)
    expect(out[i].start).toBeGreaterThanOrEqual(out[i - 1].end - 1e-6);
});

test('capSegments shows the longest lasting state of each bin', () => {
  const segs = [
    seg(0, 90, 'long'),
    seg(90, 100, 'blip'),
    seg(100, 190, 'other'),
    seg(190, 200, 'blip'),
  ];
  expect(capSegments(segs, 2).map((s) => s.state)).toEqual(['long', 'other']);
  expect(capSegments(segs, 0)).toEqual(segs);
});

test('clipSegments cuts at the edges', () => {
  const segs = [seg(0, 100, 'a'), seg(100, 200, 'b'), seg(200, 300, 'c')];
  expect(clipSegments(segs, 50, 250)).toEqual([
    seg(50, 100, 'a'),
    seg(100, 200, 'b'),
    seg(200, 250, 'c'),
  ]);
  expect(clipSegments(segs, 100, 200)).toEqual([seg(100, 200, 'b')]);
  expect(clipSegments(segs, 300, 400)).toEqual([]);
  expect(clipSegments(segs, -50, 0)).toEqual([]);
  expect(clipSegments([], 0, 10)).toEqual([]);
  expect(clipSegments(segs, -1000, 1000)).toEqual(segs);
});

test('liveSegments extends the last segment to now', () => {
  expect(liveSegments([seg(0, 100, 'on')], { state: 'on', changedAt: 0 }, 500, 0)).toEqual([
    seg(0, 500, 'on'),
  ]);
  expect(liveSegments([seg(0, 100, 'on')], undefined, 500, 0)).toEqual([seg(0, 500, 'on')]);
});

test('liveSegments starts a segment for a state that changed after the history was read', () => {
  expect(liveSegments([seg(0, 100, 'on')], { state: 'off', changedAt: 300 }, 500, 0)).toEqual([
    seg(0, 300, 'on'),
    seg(300, 500, 'off'),
  ]);
  expect(liveSegments([seg(0, 100, 'on')], { state: 'off', changedAt: null }, 500, 0)).toEqual([
    seg(0, 100, 'on'),
    seg(100, 500, 'off'),
  ]);
  expect(liveSegments([seg(200, 300, 'on')], { state: 'off', changedAt: 50 }, 500, 0)).toEqual([
    seg(200, 500, 'off'),
  ]);
});

test('liveSegments of no history is the current state from when it began', () => {
  expect(liveSegments([], { state: 'on', changedAt: 300 }, 500, 0)).toEqual([seg(300, 500, 'on')]);
  expect(liveSegments([], { state: 'on', changedAt: -50 }, 500, 0)).toEqual([seg(0, 500, 'on')]);
  expect(liveSegments([], { state: 'on', changedAt: null }, 500, 0)).toEqual([]);
  expect(liveSegments([], { state: 'on', changedAt: 900 }, 500, 0)).toEqual([]);
  expect(liveSegments([], undefined, 500, 0)).toEqual([]);
});

test('liveSegments does not mutate its input', () => {
  const segs = [seg(0, 100, 'on')];
  liveSegments(segs, { state: 'off', changedAt: 300 }, 500, 0);
  expect(segs).toEqual([seg(0, 100, 'on')]);
});

test('laneRects gives percents of the window', () => {
  const win = { from: 0, to: 1000 };
  const r = laneRects([seg(0, 250, 'a'), seg(250, 1000, 'b')], win, 400, 0);
  expect(r.map((x) => [x.x, x.w, x.seg.state])).toEqual([
    [0, 25, 'a'],
    [25, 75, 'b'],
  ]);
  expect(laneRects([seg(-500, 500, 'a')], win, 400, 0)).toEqual([
    { seg: seg(0, 500, 'a'), x: 0, w: 50 },
  ]);
  expect(laneRects([], win, 400, 0)).toEqual([]);
  expect(laneRects([seg(0, 1, 'a')], { from: 5, to: 5 }, 400, 0)).toEqual([]);
});

test('laneRects keeps a brief blip but folds blips under the merge setting', () => {
  const win = { from: 0, to: 24 * HOUR };
  const segs = [
    seg(0, 10 * HOUR, 'off'),
    seg(10 * HOUR, 10 * HOUR + 2 * MIN, 'on'),
    seg(10 * HOUR + 2 * MIN, 24 * HOUR, 'off'),
  ];
  expect(laneRects(segs, win, 360, 0)).toHaveLength(3);
  expect(laneRects(segs, win, 360, 5 * MIN)).toHaveLength(1);
});

test('laneRects never draws more than a segment per 1.5 px', () => {
  const win = { from: 0, to: 100_000 };
  const segs = Array.from({ length: 10_000 }, (_, i) =>
    seg(i * 10, i * 10 + 10, i % 2 ? 'a' : 'b'),
  );
  expect(laneRects(segs, win, 300, 0).length).toBeLessThanOrEqual(200);
  expect(laneRects(segs, win, 3000, 0).length).toBeLessThanOrEqual(400);
});

test('statesPresent: states by how long they last', () => {
  const out = statesPresent([[seg(0, 10, 'on'), seg(10, 40, 'off')], [seg(0, 30, 'on')]]);
  expect(out).toEqual([
    { state: 'on', ms: 40 },
    { state: 'off', ms: 30 },
  ]);
  expect(statesPresent([])).toEqual([]);
});
