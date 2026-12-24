import { describe, expect, it } from 'vitest';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { boxOf, unionBox } from '@/features/plan-editor/domain/selection-box.utils';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';

const upstairs = { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 };
const ground = { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 };

describe('boxOf', () => {
  it('is null for no selection and for something that is gone', () => {
    const plan = makePlan();
    expect(boxOf(plan, null)).toBeNull();
    expect(boxOf(plan, { type: 'item', id: 'gone' })).toBeNull();
    expect(boxOf(plan, { type: 'room', id: 'gone' })).toBeNull();
    expect(boxOf(plan, { type: 'opening', id: 'gone' })).toBeNull();
    expect(boxOf(plan, { type: 'wall', id: 'w1' })).toBeNull();
  });

  it('is null for an item of a kind the catalog does not know', () => {
    const plan = makePlan({ items: [makeItem({ id: 'a', kind: 'no-such-kind' })] });
    expect(boxOf(plan, { type: 'item', id: 'a' })).toBeNull();
  });

  describe('an item', () => {
    it('is its footprint and rotation, from the floor to its top', () => {
      const plan = makePlan({
        items: [makeItem({ id: 'a', x: 2, y: 3, w: 2, d: 1, h: 0.8, rot: 30 })],
      });
      const box = boxOf(plan, { type: 'item', id: 'a' });
      expect(box).toMatchObject({ x: 2, z: 3, w: 2, d: 1, rot: 30, lv: 0, y0: 0 });
      expect(box?.y1).toBeGreaterThan(0.5);
    });

    it('stands on the floor of its level and keeps the lift', () => {
      const plan = makePlan({
        levels: [ground, upstairs],
        items: [makeItem({ id: 'a', level: 'L1', elev: 1 })],
      });
      const box = boxOf(plan, { type: 'item', id: 'a' });
      expect(box?.lv).toBe(2.78);
      expect(box?.y0).toBeCloseTo(2.78 + 1, 6);
    });
  });

  describe('a room', () => {
    it('is a thin slab on its floor, centred on the room', () => {
      const plan = makePlan({ rooms: [makeRoom({ id: 'r', x: 1, y: 2, w: 4, h: 3 })] });
      expect(boxOf(plan, { type: 'room', id: 'r' })).toEqual({
        x: 3,
        z: 3.5,
        y0: 0.06,
        y1: 0.1,
        lv: 0,
        w: 4,
        d: 3,
        rot: 0,
      });
    });

    it('sits on the floor of its level', () => {
      const plan = makePlan({
        levels: [ground, upstairs],
        rooms: [makeRoom({ id: 'r', level: 'L1' })],
      });
      expect(boxOf(plan, { type: 'room', id: 'r' })).toMatchObject({ lv: 2.78, y0: 2.78 + 0.06 });
    });
  });

  describe('an opening', () => {
    const wall = makeWall({ id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 } });

    it('is centred on the wall at its position, along the wall, a little thicker than it, up to the cut-away height', () => {
      const plan = makePlan({
        walls: [wall],
        openings: [makeOpening({ id: 'o', t: 0.25, width: 0.9, sill: 0, height: 2.05 })],
      });
      const box = boxOf(plan, { type: 'opening', id: 'o' });
      expect(box).toMatchObject({ x: 1, z: 0, y0: 0, w: 0.9, rot: 0 });
      expect(box?.y1).toBe(WALL_CUT_H); // a door is drawn only up to the cut-away height
      expect(box?.d).toBeGreaterThan(0.04);
    });

    it('is cut to the wall cut-away height, unless it sits above it', () => {
      const tall = makePlan({
        walls: [wall],
        openings: [makeOpening({ id: 'o', sill: 0, height: WALL_CUT_H + 1 })],
      });
      expect(boxOf(tall, { type: 'opening', id: 'o' })?.y1).toBe(WALL_CUT_H);
      const high = makePlan({
        walls: [wall],
        openings: [makeOpening({ id: 'o', sill: WALL_CUT_H, height: 0.5 })],
      });
      expect(boxOf(high, { type: 'opening', id: 'o' })).toMatchObject({
        y0: WALL_CUT_H,
        y1: WALL_CUT_H + 0.5,
      });
    });

    it('turns with the wall', () => {
      const plan = makePlan({
        walls: [makeWall({ id: 'w1', a: { x: 0, y: 0 }, b: { x: 0, y: 4 } })],
        openings: [makeOpening({ id: 'o', t: 0.5 })],
      });
      expect(boxOf(plan, { type: 'opening', id: 'o' })).toMatchObject({ x: 0, z: 2, rot: 90 });
    });

    it('is null when its wall is gone', () => {
      const plan = makePlan({ openings: [makeOpening({ id: 'o', wallId: 'missing' })] });
      expect(boxOf(plan, { type: 'opening', id: 'o' })).toBeNull();
    });
  });
});

describe('unionBox', () => {
  const box = (x: number, z: number, w: number, d: number, rot = 0) => ({
    x,
    z,
    y0: 0,
    y1: 1,
    lv: 0,
    w,
    d,
    rot,
  });

  it('is the upright box round every box, turned ones included', () => {
    const u = unionBox([box(0, 0, 2, 2), box(4, 0, 2, 2, 90)])!;
    expect(u).toMatchObject({ x: 2, z: 0, w: 6, d: 2, rot: 0 });
    const turned = unionBox([box(0, 0, 4, 2, 90)])!; // a 4 x 2 piece turned a quarter stands 2 wide, 4 deep
    expect(turned.w).toBeCloseTo(2, 6);
    expect(turned.d).toBeCloseTo(4, 6);
  });

  it('is nothing for no boxes', () => {
    expect(unionBox([])).toBeNull();
  });
});

describe('boxOf for a tilted item', () => {
  it('keeps the yaw footprint and spans the piece from its lowest to its highest point', () => {
    const upright = makeItem({ id: 'a', kind: 'ektorp', x: 3, y: 2, w: 2, d: 0.9, h: 0.8 });
    const tilted = { ...upright, rx: 90 };
    const a = boxOf(makePlan({ items: [upright] }), { type: 'item', id: 'a' })!;
    const b = boxOf(makePlan({ items: [tilted] }), { type: 'item', id: 'a' })!;
    expect(b).toMatchObject({ x: 3, z: 2, w: 2, d: 0.9, rot: 0 });
    expect(b.y0).toBeCloseTo(0, 9);
    expect(b.y1).toBeCloseTo(0.9, 9); // lying on its back: as tall as it is deep
    expect(a.y1).not.toBeCloseTo(b.y1, 3);
  });
});
