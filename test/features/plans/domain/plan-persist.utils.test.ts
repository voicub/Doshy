import { describe, expect, it } from 'vitest';
import { OPENING_DEFAULTS } from '@/features/plans/domain/geometry.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { STARTER_VERSION, starterPlan } from '@/features/plans/domain/starter-plan.utils';
import { makeItem, makeOpening, makePlan, makeWall } from './plan.fixture';

/** What a plan saved by an older build looks like: lists missing, openings without their own size. */
type LegacyPlan = {
  walls: Plan['walls'];
  openings?: unknown[];
  rooms?: unknown[];
  items?: unknown[];
};
// a stored plan out of localStorage is only checked by its shape, so the cast is what an old save looks like to the migration
const legacy = (plan: LegacyPlan) => ({ plan: plan as Plan, time: 'night' });

type Saved = { plan?: Plan; time?: string };

/** `migratePlanState` with the plan it always leaves behind typed as present. */
function migrate(saved: Saved | undefined, version: number): Saved & { plan: Plan } {
  const next = migratePlanState(saved, version);
  if (!next.plan) throw new Error('the migration left no plan');
  return { ...next, plan: next.plan };
}

describe('migratePlanState', () => {
  describe('a plan saved by an older starter version', () => {
    it('is replaced by the starter plan', () => {
      const mine = makePlan({ walls: [makeWall({ id: 'mine' })] });

      const next = migrate({ plan: mine, time: 'night' }, STARTER_VERSION - 1);

      expect(next.plan.walls.map((w) => w.id)).not.toContain('mine');
      expect(next.plan.walls.length).toBe(starterPlan().walls.length);
      expect(next.plan.rooms.length).toBe(starterPlan().rooms.length);
    });

    it('keeps the rest of the saved state', () => {
      const next = migrate({ plan: makePlan(), time: 'night' }, 1);

      expect(next).toMatchObject({ time: 'night' });
    });
  });

  describe('a store with no plan', () => {
    it('gets the starter plan', () => {
      expect(migrate(undefined, STARTER_VERSION).plan.walls.length).toBe(
        starterPlan().walls.length,
      );
      expect(migrate({}, STARTER_VERSION).plan.rooms.length).toBe(starterPlan().rooms.length);
    });
  });

  describe('a plan saved at the current version', () => {
    it('is the work of the user and is kept', () => {
      const mine = makePlan({ walls: [makeWall({ id: 'mine' })] });

      const next = migrate({ plan: mine, time: 'night' }, STARTER_VERSION);

      expect(next.plan.walls.map((w) => w.id)).toEqual(['mine']);
      expect(next.time).toBe('night');
    });

    it('keeps the colours of a recoloured model, repairs a damaged tint and loads a plan without one', () => {
      const tint = { all: '#33aa66', materials: { Fabric: '#aa3333' } };
      const mine = makePlan({
        items: [
          makeItem({ id: 'a', tint }),
          makeItem({ id: 'b', tint: { all: 'green' } }),
          makeItem({ id: 'c' }),
        ],
      });

      const next = migrate({ plan: JSON.parse(JSON.stringify(mine)) }, STARTER_VERSION);

      expect(next.plan.items[0].tint).toEqual(tint);
      expect('tint' in next.plan.items[1]).toBe(false);
      expect('tint' in next.plan.items[2]).toBe(false);
    });

    it('keeps the texture of a retextured model, repairs a damaged skin and loads a plan without one', () => {
      const skin = { materials: { Fabric: { tex: `look:wood`, rep: [2, 2] as [number, number] } } };
      const mine = makePlan({
        items: [
          makeItem({ id: 'a', skin }),
          makeItem({ id: 'b', skin: { materials: { Fabric: { tex: 'img:nope' } } } }),
          makeItem({ id: 'c' }),
        ],
      });

      const next = migrate({ plan: JSON.parse(JSON.stringify(mine)) }, STARTER_VERSION);

      expect(next.plan.items[0].skin).toEqual(skin);
      expect('skin' in next.plan.items[1]).toBe(false);
      expect('skin' in next.plan.items[2]).toBe(false);
    });

    it('keeps the surface of a piece, repairs a damaged one and loads a plan without one', () => {
      const surface = { rough: 0.35, metal: 0.8, materials: { Fabric: { rough: 0.1 } } };
      const mine = makePlan({
        items: [
          makeItem({ id: 'a', surface }),
          makeItem({ id: 'b', surface: { rough: 7, metal: Number.NaN } }),
          makeItem({ id: 'c', surface: { materials: { x: { rough: 'bad' } } } as never }),
          makeItem({ id: 'd' }),
        ],
      });

      const next = migrate({ plan: JSON.parse(JSON.stringify(mine)) }, STARTER_VERSION);

      expect(next.plan.items[0].surface).toEqual(surface);
      expect(next.plan.items[1].surface).toEqual({ rough: 1 });
      expect('surface' in next.plan.items[2]).toBe(false);
      expect('surface' in next.plan.items[3]).toBe(false);
    });

    it('is kept for a version newer than this build knows', () => {
      const mine = makePlan({ walls: [makeWall({ id: 'mine' })] });

      expect(migrate({ plan: mine }, STARTER_VERSION + 3).plan.walls).toHaveLength(1);
    });

    it('gets empty lists where the saved plan has none', () => {
      const next = migrate(legacy({ walls: [makeWall()] }), STARTER_VERSION);

      expect(next.plan.openings).toEqual([]);
      expect(next.plan.rooms).toEqual([]);
      expect(next.plan.items).toEqual([]);
      expect(next.plan.walls).toHaveLength(1);
    });

    it('gives an opening saved without its own size the size of its kind', () => {
      const bare = [
        { id: 'd', wallId: 'w1', t: 0.5, width: 0.9, type: 'door' },
        { id: 'w', wallId: 'w1', t: 0.2, width: 1.2, type: 'window' },
      ];

      const next = migrate(legacy({ walls: [makeWall()], openings: bare }), STARTER_VERSION);

      const [door, window] = next.plan.openings;
      expect([door.sill, door.height]).toEqual([
        OPENING_DEFAULTS.door.sill,
        OPENING_DEFAULTS.door.height,
      ]);
      expect([window.sill, window.height]).toEqual([
        OPENING_DEFAULTS.window.sill,
        OPENING_DEFAULTS.window.height,
      ]);
    });

    it('leaves the size of an opening that has one', () => {
      const sized = makeOpening({ id: 'd', sill: 0.1, height: 1.5 });

      const next = migrate(legacy({ walls: [makeWall()], openings: [sized] }), STARTER_VERSION);

      expect(next.plan.openings[0]).toMatchObject({ id: 'd', sill: 0.1, height: 1.5 });
    });

    it('keeps the building, levels, bearing and the other parts of the plan', () => {
      const mine = makePlan({
        walls: [makeWall()],
        bearing: 90,
        building: { type: 'house' },
        levels: [
          { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
          { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
        ],
        added: ['kitchen-extras'],
      });

      const { plan } = migrate({ plan: mine }, STARTER_VERSION);

      expect(plan).toMatchObject({
        bearing: 90,
        building: { type: 'house' },
        levels: mine.levels,
        added: ['kitchen-extras'],
      });
    });
  });
});

describe('a plan with model curtains', () => {
  it('loads with its curtain params untouched and the items as they were', () => {
    const params = {
      curtainRole: 'blackout',
      curtainGather: 'left',
      clothHang: 2.2,
      blackoutEntity: 'cover.x',
    };
    const mine = makePlan({ items: [makeItem({ id: 'c', kind: 'my_drape_abcd', params })] });

    const next = migrate({ plan: JSON.parse(JSON.stringify(mine)) }, STARTER_VERSION);

    expect(next.plan.items[0].params).toEqual(params);
    expect(migrate({ plan: mine }, STARTER_VERSION).plan.items[0]).toBe(mine.items[0]);
  });
});
