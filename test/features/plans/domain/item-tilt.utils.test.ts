import { describe, expect, it } from 'vitest';
import { Euler, Object3D, Vector3 } from 'three';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  canTilt,
  FLAT_TILT,
  hasTilt,
  isTilted,
  normDeg,
  tiltBounds,
  tiltLift,
  tiltPose,
  withItemTilts,
} from '@/features/plans/domain/item-tilt.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import { makeItem, makePlan } from './plan.fixture';

const DEG = Math.PI / 180;
const find = (pick: (d: (typeof CATALOG)[string], k: string) => boolean) =>
  Object.entries(CATALOG).find(([k, d]) => pick(d, k))?.[0] ?? '';
const CHAIR = 'of_chair_ergo_black';

/** Where a point of the piece (its own metres, relative to its base centre) lands in the world, by the pose the mesh uses. */
function world(
  it: Parameters<typeof tiltPose>[0] & { x: number; y: number },
  p: [number, number, number],
) {
  const pose = tiltPose(it);
  const o = new Object3D();
  o.position.set(it.x + pose.offset[0], pose.offset[1], it.y + pose.offset[2]);
  o.rotation.copy(new Euler(...pose.rotation));
  o.updateMatrix();
  return new Vector3(p[0], p[1] + (it.elev ?? 0), p[2]).applyMatrix4(o.matrix);
}
const base = { x: 3, y: 4, rot: 0, w: 0.6, d: 0.4, h: 1 };

describe('normDeg', () => {
  it('keeps angles in [-180, 180) and to 0.01 degree', () => {
    expect(normDeg(190)).toBe(-170);
    expect(normDeg(-190)).toBe(170);
    expect(normDeg(180)).toBe(-180);
    expect(normDeg(360)).toBe(0);
    expect(normDeg(12.3456)).toBe(12.35);
  });
  it('turns anything that is not a finite number into 0', () => {
    for (const bad of [NaN, Infinity, '12', null, undefined, {}]) expect(normDeg(bad)).toBe(0);
    expect(Object.is(normDeg(-0), 0)).toBe(true);
  });
});

describe('tilt predicates', () => {
  it('hasTilt sees any angle, isTilted only beyond the flat tolerance', () => {
    expect(hasTilt({})).toBe(false);
    expect(hasTilt({ rz: 1 })).toBe(true);
    expect(isTilted({ rx: FLAT_TILT })).toBe(false);
    expect(isTilted({ rx: FLAT_TILT + 0.1 })).toBe(true);
    expect(isTilted({ rz: -3 })).toBe(true);
  });
});

describe('canTilt', () => {
  it('lets furniture tilt', () => {
    expect(canTilt(CATALOG[CHAIR], { kind: CHAIR })).toBe(true);
  });
  it('keeps yaw only for wall, stair, pillar, ceiling, rack, lift desk, mounted and unknown pieces', () => {
    const kinds = {
      wall: find((d) => !!d.wall),
      stair: find((d) => !!d.stair),
      pillar: find((d) => !!d.pillar),
      lift: find((d) => !!d.lift),
      rack: find((d) => !!d.rack),
      critter: find((d) => !!d.critter),
      ceiling: 'ceiling_light',
      vacuum: find((_d, k) => /robot_vacuum/.test(k)),
    };
    for (const [why, kind] of Object.entries(kinds)) {
      expect(kind, why).not.toBe('');
      expect(canTilt(CATALOG[kind], { kind }), why).toBe(false);
    }
    expect(
      canTilt(CATALOG[CHAIR], { kind: CHAIR, mount: { rack: 'r', u: 1, face: 'front' } as never }),
    ).toBe(false);
    expect(canTilt(undefined, { kind: 'nope' })).toBe(false);
  });
});

describe('tiltPose', () => {
  it('an upright piece has the plain yaw and no offset', () => {
    const p = tiltPose({ ...base, rot: 30, elev: 0.75 });
    expect(p.offset).toEqual([0, 0, 0]);
    expect(p.rotation).toEqual([0, -30 * DEG, 0, 'YXZ']);
  });

  it('turns about the base centre: the pivot stays where it was (plus the lift)', () => {
    for (const [rx, rz, rot, elev] of [
      [20, 0, 0, 0],
      [0, 35, 70, 0],
      [-40, 25, 130, 0.75],
    ]) {
      const it = { ...base, rx, rz, rot, elev };
      const at = world(it, [0, 0, 0]);
      expect(at.x).toBeCloseTo(base.x, 9);
      expect(at.z).toBeCloseTo(base.y, 9);
      expect(at.y).toBeCloseTo(elev + tiltLift(it), 9);
    }
  });

  it('positive pitch tips the top toward the front (+z), positive roll toward the right (+x)', () => {
    const pitched = world({ ...base, rx: 30 }, [0, 1, 0]);
    expect(pitched.z - base.y).toBeGreaterThan(0.4);
    expect(pitched.x).toBeCloseTo(base.x, 9);
    const rolled = world({ ...base, rz: 30 }, [0, 1, 0]);
    expect(rolled.x - base.x).toBeGreaterThan(0.4);
    expect(rolled.z).toBeCloseTo(base.y, 9);
  });

  it('applies yaw first: the tilt follows the piece round', () => {
    const turned = world({ ...base, rot: 90, rx: 30 }, [0, 1, 0]); // yaw 90 clockwise: the front (+z) now points toward -x of the plan
    expect(turned.x - base.x).toBeLessThan(-0.4);
    expect(turned.z).toBeCloseTo(base.y, 9);
  });

  it('never leaves a corner under the base plane', () => {
    for (const [rx, rz, elev] of [
      [90, 0, 0],
      [0, 90, 0],
      [37, -58, 0.4],
      [180, 0, 0],
    ]) {
      const it = { ...base, rx, rz, rot: 25, elev };
      for (const x of [-0.3, 0.3])
        for (const y of [0, 1])
          for (const z of [-0.2, 0.2])
            expect(world(it, [x, y, z]).y).toBeGreaterThanOrEqual(elev - 1e-9);
    }
  });
});

describe('tiltLift and tiltBounds', () => {
  it('lay flat on its back raises a 1 m tall piece by half its depth', () => {
    expect(tiltLift({ ...base, rx: 90 })).toBeCloseTo(0.2, 9);
    expect(tiltLift({ ...base, rz: 90 })).toBeCloseTo(0.3, 9);
    expect(tiltLift(base)).toBe(0);
  });
  it('the bounds hold every corner and start at the base plane', () => {
    const b = tiltBounds({ ...base, rx: 90 });
    expect(b.y0).toBeCloseTo(0, 9);
    expect(b.y1).toBeCloseTo(0.4, 9);
    expect(b.z1 - b.z0).toBeCloseTo(1, 9);
    expect(b.x1 - b.x0).toBeCloseTo(0.6, 9);
  });
  it('an upright box is the plain footprint and height', () => {
    expect(tiltBounds(base)).toMatchObject({ x0: -0.3, x1: 0.3, z0: -0.2, z1: 0.2, y0: 0, y1: 1 });
  });
});

describe('withItemTilts', () => {
  it('returns the same plan when no item has a tilt', () => {
    const plan = makePlan({ items: [makeItem({ id: 'a', kind: CHAIR })] });
    expect(withItemTilts(plan)).toBe(plan);
  });
  it('returns the same plan when every tilt is already valid', () => {
    const plan = makePlan({ items: [makeItem({ id: 'a', kind: CHAIR, rx: 15, rz: -30 })] });
    expect(withItemTilts(plan)).toBe(plan);
  });
  it('normalises, rounds and drops junk and zeros', () => {
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', kind: CHAIR, rx: 190, rz: 0 }),
        makeItem({ id: 'b', kind: CHAIR, rx: NaN, rz: 12.3456 }),
        makeItem({ id: 'c', kind: CHAIR, rx: '9' as unknown as number }),
      ],
    });
    const [a, b, c] = withItemTilts(plan).items;
    expect(a).toMatchObject({ rx: -170 });
    expect('rz' in a).toBe(false);
    expect(b).toMatchObject({ rz: 12.35 });
    expect('rx' in b).toBe(false);
    expect('rx' in c).toBe(false);
  });
  it('strips the tilt of a kind that cannot tilt and keeps that of an unknown kind', () => {
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', kind: 'ceiling_light', rx: 20 }),
        makeItem({ id: 'b', kind: 'from_another_build', rx: 20 }),
      ],
    });
    const [a, b] = withItemTilts(plan).items;
    expect('rx' in a).toBe(false);
    expect(b.rx).toBe(20);
  });
  it('survives the load migration and a JSON round trip', () => {
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', kind: CHAIR, rx: 45, rz: -15 }),
        makeItem({ id: 'plain', kind: CHAIR }),
      ],
    });
    const saved = JSON.parse(JSON.stringify({ plan })) as { plan: typeof plan };
    const next = migratePlanState(saved, STARTER_VERSION).plan;
    expect(next?.items[0]).toMatchObject({ rx: 45, rz: -15 });
    expect(JSON.stringify(next?.items[1])).toBe(JSON.stringify(plan.items[1])); // an item without a tilt is not touched, nor does it grow
  });
});
