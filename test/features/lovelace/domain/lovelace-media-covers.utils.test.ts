import { expect, test } from 'vitest';
import {
  COVER_FEATURE,
  coverCaps,
  coverKind,
  coverPose,
  coverShapes,
  COVER_KINDS,
  dragAxis,
  groupSummary,
  OPENING,
  poseText,
  positionFor,
  summaryLine,
  tiltOf,
  type Shape,
} from '@/features/lovelace/domain/lovelace-media-covers.utils';

const cover = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: 'cover.x',
  state,
  attributes,
});
const rects = (s: Shape[], cls: string) =>
  s.filter((x): x is Extract<Shape, { k: 'rect' }> => x.k === 'rect' && x.cls === cls);

test('the feature bitmask says what a cover supports', () => {
  expect(coverCaps(cover('open', { supported_features: 15 }))).toEqual({
    open: true,
    close: true,
    position: true,
    stop: true,
    tiltButtons: false,
    tilt: false,
  });
  expect(coverCaps(cover('open', { supported_features: 3 }))).toMatchObject({
    open: true,
    close: true,
    position: false,
    stop: false,
  });
  expect(coverCaps(cover('open', { supported_features: 255 }))).toMatchObject({
    tiltButtons: true,
    tilt: true,
    position: true,
  });
  expect(coverCaps(cover('open', { supported_features: COVER_FEATURE.OPEN }))).toMatchObject({
    open: true,
    close: false,
  });
  expect(coverCaps(cover('open', { supported_features: 0 })).open).toBe(false);
});

test('without a bitmask the attributes tell whether a position or tilt can be set', () => {
  expect(coverCaps(cover('open', { current_position: 40 }))).toMatchObject({
    open: true,
    close: true,
    position: true,
    tilt: false,
  });
  expect(coverCaps(cover('open', { current_tilt_position: 40 }))).toMatchObject({
    position: false,
    tilt: true,
  });
  expect(coverCaps(undefined)).toMatchObject({ open: true, position: false });
});

test('the kind comes from the choice, then the device class, else a blind', () => {
  expect(coverKind('garage')).toBe('garage');
  expect(coverKind('door')).toBe('garage');
  expect(coverKind('window')).toBe('blind');
  expect(coverKind('damper')).toBe('shade');
  expect(coverKind('curtain', 'gate')).toBe('gate');
  expect(coverKind('curtain', 'nonsense')).toBe('curtain');
  expect(coverKind(undefined)).toBe('blind');
  expect(coverKind(7, 7)).toBe('blind');
});

test('a position reading is the pose, clamped, and can be inverted', () => {
  expect(coverPose(cover('open', { current_position: 70 }))).toEqual({
    open: 70,
    exact: true,
    motion: null,
    state: 'open',
  });
  expect(coverPose(cover('open', { current_position: 170 })).open).toBe(100);
  expect(coverPose(cover('closed', { current_position: 0 }), true).open).toBe(100);
  expect(coverPose(cover('open', { current_position: 30 }), true).open).toBe(70);
});

test('a cover without a position is 0 or 100, and 50 while it moves', () => {
  expect(coverPose(cover('open'))).toMatchObject({ open: 100, exact: false });
  expect(coverPose(cover('closed'))).toMatchObject({ open: 0, exact: false });
  expect(coverPose(cover('opening'))).toMatchObject({ open: 50, motion: 'opening', exact: false });
  expect(coverPose(cover('closing', { current_position: 38 }))).toMatchObject({
    open: 38,
    motion: 'closing',
    exact: true,
  });
});

test('unavailable and missing covers have no position', () => {
  expect(coverPose(cover('unavailable'))).toMatchObject({
    open: null,
    motion: null,
    state: 'unavailable',
  });
  expect(coverPose(cover('unknown'))).toMatchObject({ open: null, state: 'unavailable' });
  expect(coverPose(undefined).open).toBeNull();
});

test('tilt is 0..100 or null', () => {
  expect(tiltOf(cover('open', { current_tilt_position: 60 }))).toBe(60);
  expect(tiltOf(cover('open', { current_tilt_position: 160 }))).toBe(100);
  expect(tiltOf(cover('open'))).toBeNull();
});

test('the position reads in words', () => {
  expect(poseText(coverPose(cover('open', { current_position: 70 })))).toBe('70% open');
  expect(poseText(coverPose(cover('open', { current_position: 100 })))).toBe('Open');
  expect(poseText(coverPose(cover('closed', { current_position: 0 })))).toBe('Closed');
  expect(poseText(coverPose(cover('closing', { current_position: 38 })))).toBe('Closing, 38%');
  expect(poseText(coverPose(cover('opening')))).toBe('Opening');
  expect(poseText(coverPose(cover('open')))).toBe('Open');
  expect(poseText(coverPose(cover('closed')))).toBe('Closed');
  expect(poseText(coverPose(undefined))).toBe('Unavailable');
});

test('a slider fraction is a whole percent position, flipped for inverted covers', () => {
  expect(positionFor(0.756)).toBe(76);
  expect(positionFor(1.5)).toBe(100);
  expect(positionFor(-2)).toBe(0);
  expect(positionFor(0.25, true)).toBe(75);
});

test('curtains and gates drag sideways, the rest up and down, unless chosen', () => {
  expect(dragAxis('curtain', 'auto')).toBe('horizontal');
  expect(dragAxis('gate', undefined)).toBe('horizontal');
  expect(dragAxis('blind', 'auto')).toBe('vertical');
  expect(dragAxis('garage', undefined)).toBe('vertical');
  expect(dragAxis('blind', 'horizontal')).toBe('horizontal');
  expect(dragAxis('curtain', 'vertical')).toBe('vertical');
});

test('a blind covers more of the opening the less open it is', () => {
  const covered = (open: number) =>
    Math.max(0, ...rects(coverShapes('blind', open), 'slat').map((s) => s.y + s.h - OPENING.y));
  expect(covered(1)).toBe(0);
  expect(covered(0.5)).toBeGreaterThan(30);
  expect(covered(0.5)).toBeLessThanOrEqual(40);
  expect(covered(0)).toBeGreaterThan(75);
  expect(covered(0)).toBeLessThanOrEqual(80);
  expect(covered(0.2)).toBeGreaterThan(covered(0.6));
});

test('tilting a blind thins its slats; a shutter has solid ones', () => {
  const slat = (tilt: number | null) => rects(coverShapes('blind', 0.5, tilt), 'slat')[0].h;
  expect(slat(1)).toBeLessThan(slat(0));
  expect(slat(null)).toBeGreaterThan(slat(1));
  expect(rects(coverShapes('shutter', 0.5), 'shutter')[0].h).toBeGreaterThan(5);
});

test('a roller shade is one panel as tall as it is closed', () => {
  const fabric = rects(coverShapes('shade', 0.25), 'fabric');
  expect(fabric).toHaveLength(1);
  expect(fabric[0].h).toBeCloseTo(60, 1);
  expect(rects(coverShapes('shade', 1), 'fabric')).toHaveLength(0);
});

test('curtain panels meet in the middle when closed and leave the sides when open', () => {
  const closed = rects(coverShapes('curtain', 0), 'fabric');
  expect(closed).toHaveLength(2);
  expect(closed[0].w).toBeCloseTo(40, 1);
  expect(closed[1].x).toBeCloseTo(50, 1);
  const half = rects(coverShapes('curtain', 0.5), 'fabric');
  expect(half[0].w).toBeCloseTo(20, 1);
  const open = rects(coverShapes('curtain', 1), 'fabric');
  expect(open.every((p) => p.w <= 5)).toBe(true);
});

test('a garage door has four sections that rise out of the opening', () => {
  expect(rects(coverShapes('garage', 0), 'section')).toHaveLength(4);
  expect(rects(coverShapes('garage', 0.5), 'section')).toHaveLength(2);
  expect(rects(coverShapes('garage', 1), 'section')).toHaveLength(0);
});

test('awning stripes and a gate panel follow the same rule', () => {
  expect(rects(coverShapes('awning', 0), 'stripea')).toHaveLength(4);
  expect(rects(coverShapes('awning', 1), 'stripea')).toHaveLength(0);
  expect(rects(coverShapes('gate', 0), 'gate')[0].w).toBeCloseTo(80, 1);
  expect(rects(coverShapes('gate', 0.5), 'gate')[0].w).toBeCloseTo(40, 1);
  expect(rects(coverShapes('gate', 1), 'gate')).toHaveLength(0);
});

test('every kind draws inside the 100 unit square at every position, even with bad input', () => {
  for (const kind of COVER_KINDS)
    for (const open of [-1, 0, 0.13, 0.5, 0.99, 1, 4, NaN]) {
      const shapes = coverShapes(kind, open, 0.5);
      for (const s of shapes)
        if (s.k === 'rect') {
          expect(s.x, `${kind} ${open}`).toBeGreaterThanOrEqual(0);
          expect(s.y).toBeGreaterThanOrEqual(0);
          expect(s.x + s.w).toBeLessThanOrEqual(100);
          expect(s.y + s.h).toBeLessThanOrEqual(100);
          expect(Number.isFinite(s.w + s.h)).toBe(true);
        }
    }
});

test('the group summary counts open, closed and moving covers', () => {
  const poses = [
    cover('open', { current_position: 70 }),
    cover('open'),
    cover('closed'),
    cover('closing', { current_position: 30 }),
    cover('unavailable'),
  ].map((c) => coverPose(c));
  const s = groupSummary(poses);
  expect(s).toEqual({ open: 2, closed: 1, moving: 1, total: 5 });
  expect(summaryLine(s)).toBe('2 open, 1 closed, 1 moving');
  expect(summaryLine(groupSummary([]))).toBe('');
});
