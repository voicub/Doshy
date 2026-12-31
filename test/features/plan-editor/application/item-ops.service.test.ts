import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cloneItem,
  duplicateItem,
  liftItem,
  once,
  toggleLock,
  turnItem,
} from '@/features/plan-editor/application/item-ops.service';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const get = () => useStore.getState();
const itemOf = (id: string) => get().plan.items.find((i) => i.id === id);

function load(plan: Plan) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan, view: 'furniture' }); // the furniture view is where a placed copy is selected
}

describe('item ops', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('once', () => {
    it('makes several changes one undo step', () => {
      load(makePlan({ items: [makeItem({ id: 'a' })] }));
      once(() => {
        get().patch('item', 'a', { x: 2 });
        get().patch('item', 'a', { y: 3 });
      });
      expect(itemOf('a')).toMatchObject({ x: 2, y: 3 });
      expect(get().past).toHaveLength(1);
    });

    it('joins the gesture that is already running', () => {
      load(makePlan({ items: [makeItem({ id: 'a' })] }));
      get().beginEdit();
      once(() => get().patch('item', 'a', { x: 2 }));
      expect(get().gesture).toBe(true);
      get().endEdit();
      expect(get().past).toHaveLength(1);
    });
  });

  describe('cloneItem', () => {
    it('adds a copy that keeps size, colour, rotation and elevation, and selects it', () => {
      const src = makeItem({ id: 'a', w: 1.5, d: 0.7, h: 0.9, color: '#ff0000', elev: 0.2 });
      load(makePlan({ items: [src] }));

      cloneItem(src, 3, 4, 90);

      expect(get().plan.items).toHaveLength(2);
      const copy = get().plan.items[1];
      expect(copy).toMatchObject({
        kind: src.kind,
        x: 3,
        y: 4,
        rot: 90,
        w: 1.5,
        d: 0.7,
        h: 0.9,
        color: '#ff0000',
        elev: 0.2,
      });
      expect(get().sel).toEqual({ type: 'item', id: copy.id });
      expect(get().past).toHaveLength(1);
    });

    it('brings the colours of a recoloured model along', () => {
      const tint = { all: '#33aa66', materials: { Fabric: '#aa3333' } };
      const src = makeItem({ id: 'a', tint });
      load(makePlan({ items: [src] }));

      cloneItem(src, 3, 4);

      expect(get().plan.items[1].tint).toEqual(tint);
    });

    it('brings the textures of a retextured model along', () => {
      const skin = { materials: { Fabric: { tex: 'look:leather', rot: 90 } } };
      const src = makeItem({ id: 'a', skin });
      load(makePlan({ items: [src] }));

      cloneItem(src, 3, 4);

      expect(get().plan.items[1].skin).toEqual(skin);
    });

    it('brings the surface of a piece along', () => {
      const surface = { rough: 0.2, metal: 0.9, materials: { Fabric: { metal: 0 } } };
      const src = makeItem({ id: 'a', surface });
      load(makePlan({ items: [src] }));

      cloneItem(src, 3, 4);

      expect(get().plan.items[1].surface).toEqual(surface);
    });

    it('brings the looks of a car along and leaves the options that drive a device behind', () => {
      const src = makeItem({
        id: 'a',
        params: {
          finish: 'matte',
          plate: 'AB 123',
          camera: 'camera.garage',
          battery: 'sensor.car',
        },
      });
      load(makePlan({ items: [src] }));

      cloneItem(src, 3, 4);

      expect(get().plan.items[1].params).toEqual({ finish: 'matte', plate: 'AB 123' });
    });

    it('does not copy the Home Assistant link: it would drive the same device twice', () => {
      const src = makeItem({ id: 'a', entity: 'light.sofa' });
      load(makePlan({ items: [src] }));

      cloneItem(src, 3, 4);

      expect(get().plan.items[1].entity).toBeUndefined();
    });
  });

  describe('duplicateItem', () => {
    it('puts a plain piece 0.3 m diagonally from the original', () => {
      const src = makeItem({ id: 'a', kind: 'ektorp', x: 1, y: 1 });
      load(makePlan({ items: [src] }));

      duplicateItem(src);

      expect(get().plan.items[1]).toMatchObject({ x: 1.3, y: 1.3 });
    });
  });

  describe('turnItem', () => {
    it('turns by the given degrees, wrapping both ways', () => {
      load(makePlan({ items: [makeItem({ id: 'a', rot: 350 })] }));
      turnItem('a', 20);
      expect(itemOf('a')?.rot).toBe(10);
      turnItem('a', -20);
      expect(itemOf('a')?.rot).toBe(350);
    });

    it('leaves a locked item alone', () => {
      load(makePlan({ items: [makeItem({ id: 'a', rot: 0, locked: true })] }));
      turnItem('a', 90);
      expect(itemOf('a')?.rot).toBe(0);
    });

    it('pushes the item off the wall it would turn into', () => {
      const wall = makeWall({ a: { x: -3, y: 0 }, b: { x: 3, y: 0 } });
      load(
        makePlan({
          walls: [wall],
          items: [makeItem({ id: 'a', x: 0, y: 0.6, w: 2, d: 0.9, rot: 0 })],
        }),
      );
      turnItem('a', 90);
      const it = itemOf('a');
      expect(it?.rot).toBe(90);
      expect(it?.y).toBeGreaterThan(0.6);
    });

    it('ignores an item that is gone', () => {
      load(makePlan());
      expect(() => turnItem('gone', 90)).not.toThrow();
    });
  });

  describe('liftItem', () => {
    it('raises by 5 cm and lowers by 5 cm, 1 cm when fine', () => {
      load(makePlan({ items: [makeItem({ id: 'a' })] }));
      liftItem('a', 1, false);
      expect(itemOf('a')?.elev).toBeCloseTo(0.05);
      liftItem('a', 1, true);
      expect(itemOf('a')?.elev).toBeCloseTo(0.06);
      liftItem('a', -1, false);
      expect(itemOf('a')?.elev).toBeCloseTo(0.01);
    });

    it('never goes below the floor and drops the field when back on it', () => {
      load(makePlan({ items: [makeItem({ id: 'a', elev: 0.05 })] }));
      liftItem('a', -1, false);
      expect(itemOf('a')?.elev).toBeUndefined();
      const before = get().plan;
      liftItem('a', -1, false);
      expect(get().plan).toBe(before);
    });

    it('leaves a locked item alone', () => {
      load(makePlan({ items: [makeItem({ id: 'a', locked: true })] }));
      liftItem('a', 1, false);
      expect(itemOf('a')?.elev).toBeUndefined();
    });
  });

  describe('toggleLock', () => {
    it('locks and unlocks', () => {
      load(makePlan({ items: [makeItem({ id: 'a' })] }));
      toggleLock('a');
      expect(itemOf('a')?.locked).toBe(true);
      toggleLock('a');
      expect(itemOf('a')?.locked).toBeUndefined();
    });
  });
});

describe('a copy of a tilted piece', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps its pitch and roll', () => {
    const src = makeItem({
      id: 's',
      kind: 'of_chair_ergo_black',
      x: 1,
      y: 1,
      w: 0.6,
      d: 0.6,
      h: 1,
      rx: 30,
      rz: -15,
    });
    load(makePlan({ items: [src] }));
    cloneItem(src, 3, 4);
    const copy = get().plan.items.find((i) => i.id !== 's');
    expect(copy).toMatchObject({ rx: 30, rz: -15, x: 3, y: 4 });
  });
});
