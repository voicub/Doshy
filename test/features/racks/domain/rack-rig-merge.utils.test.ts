import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { localPose } from '@/features/racks/domain/rack-geometry.utils';
import { rigGearOf } from '@/features/racks/domain/rack-rig-gear.utils';
import {
  MAX_SPINNERS,
  type MergePlan,
  lookKey,
  lookOf,
  planRigMerge,
  posesOf,
} from '@/features/racks/domain/rack-rig-merge.utils';
import { gearItem, rackItem } from './rack-core.fixture';

const rack = rackItem('r');
const spec = CATALOG[rack.kind].rack!;
const sw = gearItem('s', 'rg_switch_24', { rack: 'r', u: 3 });
const srv = gearItem('v', 'rg_server_2u', { rack: 'r', u: 10 });
const fan = gearItem('f', 'rg_fan_1u', { rack: 'r', u: 20 });
const gear = rigGearOf([rack, sw, srv, fan], 'r');
const plain = { detail: 2, textures: 0, spin: false } as const;

const count = (p: MergePlan) => p.groups.reduce((n, g) => n + g.parts.length, 0);

describe('planRigMerge', () => {
  it('puts every part that looks the same into one group, across all pieces', () => {
    const plan = planRigMerge(spec, gear, plain);
    const keys = plan.groups.map((g) => g.key);
    expect(new Set(keys).size).toBe(keys.length);
    // a rack of three pieces is a handful of meshes, far fewer than its parts
    const parts = gear.reduce((n, g) => n + CATALOG[g.kind].parts.length, 0);
    expect(plan.groups.length).toBeLessThan(parts / 4);
    expect(count(plan)).toBe(parts);
    const devs = new Set(plan.groups.flatMap((g) => g.parts.map((p) => p.dev)));
    expect(devs.size).toBe(gear.length);
  });

  it('leaves out the parts of a higher detail level than the tier asks for', () => {
    const none = count(planRigMerge(spec, gear, { ...plain, detail: 0 }));
    const trims = count(planRigMerge(spec, gear, { ...plain, detail: 1 }));
    const all = count(planRigMerge(spec, gear, { ...plain, detail: 2 }));
    expect(none).toBeLessThan(trims);
    expect(trims).toBeLessThan(all);
    const noDetail = planRigMerge(spec, gear, { ...plain, detail: 0 });
    for (const g of noDetail.groups)
      for (const p of g.parts)
        expect(CATALOG[gear[p.dev].kind].parts[p.part].detail).toBeUndefined();
  });

  it('keeps each fan as one mesh of its own where fans can turn, up to the cap', () => {
    const still = planRigMerge(spec, gear, plain);
    expect(still.spinners).toEqual([]);
    const turning = planRigMerge(spec, gear, { ...plain, spin: true });
    expect(turning.spinners).toHaveLength(4); // the fan panel has four fans
    expect(turning.spinners.every((s) => gear[s.dev].kind === 'rg_fan_1u')).toBe(true);
    expect(turning.spinners.every((s) => s.parts.length === 2 && s.axis === 'z')).toBe(true); // two crossed blades per fan
    // a spinner is out of the merge, so the totals still add up
    const blades = turning.spinners.reduce((n, s) => n + s.parts.length, 0);
    expect(count(turning) + blades).toBe(count(still));
    const many = rigGearOf(
      [
        rack,
        ...Array.from({ length: 8 }, (_, i) =>
          gearItem(`f${i}`, 'rg_fan_1u', { rack: 'r', u: 1 + i * 2 }),
        ),
      ],
      'r',
    );
    const capped = planRigMerge(spec, many, { ...plain, spin: true });
    expect(capped.spinners).toHaveLength(MAX_SPINNERS); // 32 fans, 24 meshes: the rest stand still, merged
    expect(count(capped) + capped.spinners.reduce((n, s) => n + s.parts.length, 0)).toBe(
      count(planRigMerge(spec, many, plain)),
    );
  });

  it('puts see-through parts last so they are sorted after the opaque ones', () => {
    const groups = planRigMerge(spec, gear, plain).groups;
    const firstGlass = groups.findIndex((g) => g.look.glass);
    if (firstGlass >= 0) expect(groups.slice(firstGlass).every((g) => g.look.glass)).toBe(true);
  });

  it('gives every piece its pose in the rack frame', () => {
    const plan = planRigMerge(spec, gear, plain);
    expect(plan.poses).toEqual(posesOf(spec, gear));
    expect(plan.poses[0]).toEqual(localPose(spec, CATALOG['rg_switch_24'] as never, gear[0].mount));
  });

  it('skips a kind the catalog no longer knows', () => {
    const ghost = [{ id: 'g', kind: 'nope', mount: { rack: 'r', u: 1 } }];
    const plan = planRigMerge(spec, ghost, plain);
    expect(plan.groups).toEqual([]);
    expect(plan.poses).toEqual([null]);
  });
});

describe('lookOf', () => {
  it('keys on colour, roughness, metalness and glass, case insensitively', () => {
    const a = lookOf({ c: '#AABBCC' }, 0);
    const b = lookOf({ c: '#aabbcc' }, 0);
    expect(lookKey(a)).toBe(lookKey(b));
    expect(lookKey(lookOf({ c: '#aabbcc', glass: true }, 0))).not.toBe(lookKey(a));
    expect(lookKey(lookOf({ c: '#aabbcc', rough: 0.2 }, 0))).not.toBe(lookKey(a));
  });

  it('is metal only on textured tiers', () => {
    expect(lookOf({ c: '#777777', metal: 0.8 }, 0).metal).toBe(0);
    expect(lookOf({ c: '#777777', metal: 0.8 }, 1).metal).toBe(0.8);
  });
});
