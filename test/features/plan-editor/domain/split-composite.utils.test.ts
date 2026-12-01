import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import {
  canSeparate,
  splitAllComposites,
  splitComposite,
} from '@/features/plan-editor/domain/split-composite.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const def = (w: number, d: number, h: number, extra: Partial<Def> = {}): Def => ({
  label: 'Test',
  brand: 'Generic',
  cat: 'Kitchen & dining',
  w,
  d,
  h,
  parts: [{ p: [0, h / 2, 0], s: [w, h, d], c: '#888' }],
  ...extra,
});

beforeAll(() => {
  CATALOG.zz_old = def(0.8, 0.6, 1.15, {
    legacy: true,
    splitInto: [
      { kind: 'zz_base', dx: 0, dy: 0 },
      { kind: 'zz_sink', dx: 0.2, dy: -0.1, elev: 0.9 },
      { kind: 'zz_tap', dx: 0, dy: -0.2, elev: 0.92, rot: 90, entity: true },
    ],
  });
  CATALOG.zz_base = def(0.8, 0.6, 0.9);
  CATALOG.zz_sink = def(0.4, 0.4, 0.2);
  CATALOG.zz_tap = def(0.05, 0.05, 0.25);
  CATALOG.zz_plain = def(0.5, 0.5, 0.5);
});
afterAll(() => {
  for (const k of ['zz_old', 'zz_base', 'zz_sink', 'zz_tap', 'zz_plain']) delete CATALOG[k];
});

const old = (over = {}) =>
  makeItem({ id: 'o', kind: 'zz_old', x: 3, y: 2, rot: 0, w: 0.8, d: 0.6, h: 1.15, ...over });

describe('splitComposite', () => {
  it('knows which kinds have a recipe', () => {
    expect(canSeparate('zz_old')).toBe(true);
    expect(canSeparate('zz_plain')).toBe(false);
    expect(canSeparate('no-such-kind')).toBe(false);
  });

  it('puts the empty carcass where the piece was, under the same id, and each part at its old spot', () => {
    const plan = makePlan({
      items: [makeItem({ id: 'keep', kind: 'zz_plain' }), old({ elev: 0.1 })],
    });
    const out = splitComposite(plan, 'o');
    expect(out?.items.map((i) => i.kind)).toEqual(['zz_plain', 'zz_base', 'zz_sink', 'zz_tap']);
    const [, base, sink, tap] = out?.items ?? [];
    expect(base).toMatchObject({ id: 'o', x: 3, y: 2, w: 0.8, d: 0.6, h: 0.9, elev: 0.1 });
    expect(sink).toMatchObject({ x: 3.2, y: 1.9, elev: 1 });
    expect(sink.id).not.toBe('o');
    expect(tap).toMatchObject({ x: 3, y: 1.8, elev: 1.02, rot: 90 });
  });

  it('carries the offsets of the parts round with a turned piece', () => {
    const out = splitComposite(makePlan({ items: [old({ rot: 90 })] }), 'o');
    // a piece turned 90 degrees clockwise: local +x runs along plan +y, local front (+dy) along plan -x
    expect(out?.items[1]).toMatchObject({ x: 3.1, y: 2.2, rot: 90 });
    expect(out?.items[2]).toMatchObject({ x: 3.2, y: 2, rot: 180 });
  });

  it('scales offsets, sizes and heights with a piece that was resized', () => {
    const out = splitComposite(makePlan({ items: [old({ w: 1.6, d: 0.6, h: 2.3 })] }), 'o');
    expect(out?.items[1]).toMatchObject({ x: 3.4, w: 0.8, d: 0.4, h: 0.4, elev: 1.8 });
  });

  it('gives the linked entity to the flagged part, else to the carcass, and drops params', () => {
    const flagged = splitComposite(
      makePlan({ items: [old({ entity: 'switch.hob', params: { calX: 1 } })] }),
      'o',
    );
    expect(flagged?.items.map((i) => i.entity)).toEqual([undefined, undefined, 'switch.hob']);
    expect(flagged?.items.every((i) => !i.params)).toBe(true);
    CATALOG.zz_old = {
      ...CATALOG.zz_old,
      splitInto: [
        { kind: 'zz_base', dx: 0, dy: 0 },
        { kind: 'zz_sink', dx: 0, dy: 0 },
      ],
    };
    const plain = splitComposite(makePlan({ items: [old({ entity: 'switch.hob' })] }), 'o');
    expect(plain?.items.map((i) => i.entity)).toEqual(['switch.hob', undefined]);
  });

  it('keeps the finish, the lock and the level on every part', () => {
    const out = splitComposite(
      makePlan({ items: [old({ color: '#123456', locked: true, level: 'up' })] }),
      'o',
    );
    expect(out?.items.every((i) => i.color === '#123456' && i.locked && i.level === 'up')).toBe(
      true,
    );
  });

  it('returns null for a missing item or a kind with no recipe and leaves the plan alone', () => {
    const plan = makePlan({ items: [makeItem({ id: 'p', kind: 'zz_plain' })] });
    expect(splitComposite(plan, 'p')).toBeNull();
    expect(splitComposite(plan, 'nope')).toBeNull();
    expect(plan.items).toHaveLength(1);
  });
});

describe('splitAllComposites', () => {
  it('separates every composite and counts them', () => {
    const plan = makePlan({
      items: [old({ id: 'a' }), makeItem({ id: 'p', kind: 'zz_plain' }), old({ id: 'b', x: 6 })],
    });
    const { plan: out, count } = splitAllComposites(plan);
    expect(count).toBe(2);
    expect(out.items.some((i) => i.kind === 'zz_old')).toBe(false);
    expect(out.items).toHaveLength(1 + 2 * CATALOG.zz_old.splitInto!.length);
  });

  it('changes nothing when there is nothing to separate', () => {
    const plan = makePlan({ items: [makeItem({ kind: 'zz_plain' })] });
    expect(splitAllComposites(plan)).toEqual({ plan, count: 0 });
  });
});
