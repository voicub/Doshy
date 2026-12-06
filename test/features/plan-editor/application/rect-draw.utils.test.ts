import { describe, expect, it } from 'vitest';
import {
  bigEnough,
  cornersRect,
  hostRoom,
  isRectTap,
  MIN_ROOM_DRAW,
  MIN_VOID_DRAW,
  rectRelease,
} from '@/features/plan-editor/application/rect-draw.utils';
import { makeRoom } from '@test/features/plans/domain/plan.fixture';

const A = { x: 1, y: 1 };
const B = { x: 3, y: 2.5 };
const TINY = { x: 1.1, y: 1.1 };

describe('bigEnough', () => {
  it('needs both sides at the minimum, whichever way the corners run', () => {
    expect(bigEnough(A, B, MIN_ROOM_DRAW)).toBe(true);
    expect(bigEnough(B, A, MIN_ROOM_DRAW)).toBe(true);
    expect(bigEnough(A, { x: 3, y: 1.2 }, MIN_ROOM_DRAW)).toBe(false);
    expect(bigEnough(A, { x: 1.5, y: 1.5 }, MIN_ROOM_DRAW)).toBe(true); // exactly the minimum counts
  });

  it('a stairs opening may be a little smaller than a room', () => {
    const c = { x: 1.45, y: 1.45 };
    expect(bigEnough(A, c, MIN_ROOM_DRAW)).toBe(false);
    expect(bigEnough(A, c, MIN_VOID_DRAW)).toBe(true);
  });
});

describe('isRectTap', () => {
  const at = (dx: number, dy: number, pointerType: string) => ({
    clientX: 100 + dx,
    clientY: 100 + dy,
    pointerType,
  });
  const press = { x: 100, y: 100 };

  it('a mouse that stayed put or wobbled a few pixels tapped', () => {
    expect(isRectTap(press, at(0, 0, 'mouse'))).toBe(true);
    expect(isRectTap(press, at(3, 4, 'mouse'))).toBe(true);
    expect(isRectTap(press, at(8, 0, 'mouse'))).toBe(false);
  });

  it('a finger gets more room than a mouse', () => {
    expect(isRectTap(press, at(10, 0, 'touch'))).toBe(true);
    expect(isRectTap(press, at(10, 0, 'mouse'))).toBe(false);
    expect(isRectTap(press, at(20, 0, 'touch'))).toBe(false);
  });
});

describe('rectRelease', () => {
  const min = MIN_ROOM_DRAW;

  it('a first press that did not drag keeps its corner, however far the pointer is', () => {
    expect(rectRelease({ start: A, end: A, tap: true, second: false, min })).toBe('pend');
    expect(rectRelease({ start: A, end: B, tap: true, second: false, min })).toBe('pend');
  });

  it('a real drag commits where it ends, or is dropped when too small', () => {
    expect(rectRelease({ start: A, end: B, tap: false, second: false, min })).toBe('commit');
    expect(rectRelease({ start: A, end: TINY, tap: false, second: false, min })).toBe('drop');
  });

  it('the second tap commits when the rectangle is big enough, else the first corner stays', () => {
    expect(rectRelease({ start: A, end: B, tap: true, second: true, min })).toBe('commit');
    expect(rectRelease({ start: A, end: TINY, tap: true, second: true, min })).toBe('pend');
  });

  it('a second press that is dragged commits where it is let go, with the same minimum', () => {
    expect(rectRelease({ start: A, end: B, tap: false, second: true, min })).toBe('commit');
    expect(rectRelease({ start: A, end: TINY, tap: false, second: true, min })).toBe('pend');
  });

  it('uses the minimum it is given', () => {
    const c = { x: 1.45, y: 1.45 };
    const r = (m: number) => rectRelease({ start: A, end: c, tap: true, second: true, min: m });
    expect(r(MIN_ROOM_DRAW)).toBe('pend');
    expect(r(MIN_VOID_DRAW)).toBe('commit');
  });
});

describe('cornersRect', () => {
  it('is the same box whichever corner comes first', () => {
    const box = { x: 1, y: 1, w: 2, h: 1.5 };
    expect(cornersRect(A, B)).toEqual(box);
    expect(cornersRect(B, A)).toEqual(box);
    expect(cornersRect({ x: 3, y: 1 }, { x: 1, y: 2.5 })).toEqual(box);
  });
});

describe('hostRoom', () => {
  const rooms = [makeRoom({ id: 'r1' }), makeRoom({ id: 'r2', x: 10, parent: 'r1' })];

  it('finds the room that holds the corner', () => {
    expect(hostRoom(rooms, { x: 1, y: 1 })?.id).toBe('r1');
    expect(hostRoom(rooms, { x: 4, y: 3 })?.id).toBe('r1'); // the edge counts
  });

  it('is nothing outside every room, and an alcove never hosts', () => {
    expect(hostRoom(rooms, { x: 5, y: 1 })).toBeUndefined();
    expect(hostRoom(rooms, { x: 11, y: 1 })).toBeUndefined();
  });
});
