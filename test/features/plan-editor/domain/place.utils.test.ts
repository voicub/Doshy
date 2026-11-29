import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  clsOf,
  familyOf,
  fp,
  ghostAt,
  snapModuleItem,
} from '@/features/plan-editor/domain/place.utils';
import { makeItem, makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';

const familyKind = Object.keys(CATALOG).find((k) => CATALOG[k].family);

describe('place utils', () => {
  it('takes the footprint of an item and nothing else', () => {
    expect(fp(makeItem({ x: 1, y: 2, w: 3, d: 4, rot: 90 }))).toEqual({
      x: 1,
      y: 2,
      w: 3,
      d: 4,
      rot: 90,
    });
  });

  it('classifies a known kind by its catalog entry and an unknown one by its height', () => {
    expect(clsOf('ektorp')).toBe('floor');
    expect(clsOf('no-such-kind', 0.02)).toBe('flat');
    expect(clsOf('no-such-kind', 2)).toBe('floor');
  });

  it('knows the modular family of a kind, if any', () => {
    expect(familyOf('ektorp')).toBeUndefined();
    expect(familyOf('no-such-kind')).toBeUndefined();
    expect(familyOf(familyKind ?? '')).toBe('eket');
  });

  describe('ghostAt', () => {
    const plan = makePlan();

    it('gives nothing for a kind the catalog does not know', () => {
      expect(ghostAt('no-such-kind', { x: 1, y: 1 }, 0, plan, 'L0', true, [])).toBeNull();
    });

    it('lands a free piece on the cursor and is not blocked in an empty plan', () => {
      const g = ghostAt('ektorp', { x: 2, y: 2 }, 0, plan, 'L0', true, []);
      expect(g).toMatchObject({ x: 2, y: 2, rot: 0, blocked: false });
      expect(g?.elev).toBeUndefined();
    });

    it('is blocked when the cursor sits inside a wall, and the ghost stays out of it', () => {
      const walls = [makeWall({ a: { x: 0, y: 0 }, b: { x: 6, y: 0 } })];
      const g = ghostAt('ektorp', { x: 3, y: 0 }, 0, plan, 'L0', true, walls);
      expect(g?.blocked).toBe(true);
      expect(Math.abs(g?.y ?? 0)).toBeGreaterThan(0.1);
    });

    it('hangs a modular piece at the default mount height', () => {
      if (!familyKind) throw new Error('the catalog has no modular family');
      const g = ghostAt(familyKind, { x: 2, y: 2 }, 0, plan, 'L0', true, []);
      expect(g?.elev).toBeGreaterThan(0);
      expect(g?.snap?.elev).toBe(g?.elev);
    });
  });

  describe('snapModuleItem', () => {
    it('snaps flush against a neighbour of the same family on the same level', () => {
      if (!familyKind) throw new Error('the catalog has no modular family');
      const def = CATALOG[familyKind];
      const next = makeItem({
        id: 'n',
        kind: familyKind,
        x: 0,
        y: 0,
        w: def.w,
        d: def.d,
        h: def.h,
        elev: 1.4,
      });
      const plan = makePlan({ items: [next] });
      const s = snapModuleItem(
        def,
        { x: def.w + 0.01, y: 0, rot: 0, elev: 1.4 },
        'eket',
        plan,
        'L0',
        undefined,
      );
      expect(s.x).toBeCloseTo(def.w, 2);
    });

    it('ignores the piece itself and other families', () => {
      if (!familyKind) throw new Error('the catalog has no modular family');
      const def = CATALOG[familyKind];
      const same = makeItem({
        id: 'me',
        kind: familyKind,
        x: 0,
        y: 0,
        w: def.w,
        d: def.d,
        h: def.h,
        elev: 1.4,
      });
      const plan = makePlan({ items: [same, makeItem({ id: 'o', kind: 'ektorp', x: 1, y: 0 })] });
      const s = snapModuleItem(
        def,
        { x: 0.5, y: 0.5, rot: 0, elev: 1.4 },
        'eket',
        plan,
        'L0',
        'me',
      );
      expect(s).toMatchObject({ x: 0.5, y: 0.5, label: null });
    });
  });
});
