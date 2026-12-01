// Every legacy composite of the catalog (a kitchen unit with its sink built in, a sofa with its cushions) carries a recipe: "Separate parts" must work for all of them.
import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { splitComposite } from '@/features/plan-editor/domain/split-composite.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const composites = Object.entries(CATALOG).filter(([, d]) => d.splitInto);
const TOL = 0.05; // a part's centre may sit this far outside the footprint (a tap behind the sink, a rail)

describe('catalog split recipes', () => {
  it('has composites to separate', () => {
    expect(composites.length).toBeGreaterThan(5);
  });

  it.each(composites)('%s: a legacy piece whose recipe resolves to existing kinds', (kind, def) => {
    expect(def.legacy).toBe(true);
    const parts = def.splitInto ?? [];
    const missing = parts.filter((p) => !CATALOG[p.kind]).map((p) => p.kind);
    expect(missing).toEqual([]);
    const carcass = CATALOG[parts[0].kind];
    // entry 0 is a piece that renders and has no recipe of its own; it is offered except for the hidden frame and hat rack remnants of the KALLSÖ hall pieces
    // (catalog-splits-kallso.utils.ts), checked in catalog-kallso.utils.test.ts, and the derived families, checked in catalog-splits.utils.test.ts
    expect(carcass.splitInto).toBeUndefined();
    expect(parts.filter((p) => p.entity).length).toBeLessThanOrEqual(1);
    expect(kind).not.toBe(parts[0].kind);
  });

  it.each(composites)(
    '%s: separating a turned, lifted piece keeps every part over it',
    (kind, def) => {
      const item = makeItem({
        id: 'x',
        kind,
        x: 4,
        y: 3,
        rot: 60,
        w: def.w,
        d: def.d,
        h: def.h,
        elev: 0.2,
      });
      const out = splitComposite(makePlan({ items: [item] }), 'x');
      expect(out?.items.length).toBe(def.splitInto?.length);
      const a = (60 * Math.PI) / 180;
      for (const p of out?.items ?? []) {
        const dx = p.x - 4;
        const dy = p.y - 3;
        const u = dx * Math.cos(a) + dy * Math.sin(a);
        const v = -dx * Math.sin(a) + dy * Math.cos(a);
        expect(Math.abs(u)).toBeLessThanOrEqual(def.w / 2 + TOL);
        expect(Math.abs(v)).toBeLessThanOrEqual(def.d / 2 + TOL);
        expect(p.elev ?? 0).toBeGreaterThanOrEqual(0.2 - 0.05); // a part may sit a hair into its base;
        expect(CATALOG[p.kind]).toBeDefined();
      }
      const e = def.splitInto?.[0];
      expect(out?.items[0]).toMatchObject({ id: 'x', kind: e?.kind });
      // a carcass is centred (offset 0) except the fitted ones (a bench frame beside its drawer unit), which carry their offset round with the turn
      expect(out?.items[0].x).toBeCloseTo(
        4 + (e?.dx ?? 0) * Math.cos(a) - (e?.dy ?? 0) * Math.sin(a),
        2,
      );
      expect(out?.items[0].y).toBeCloseTo(
        3 + (e?.dx ?? 0) * Math.sin(a) + (e?.dy ?? 0) * Math.cos(a),
        2,
      );
    },
  );
});
