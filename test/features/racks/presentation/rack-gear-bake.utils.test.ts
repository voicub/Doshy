import { describe, expect, it } from 'vitest';
import type { Box3 } from 'three';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { rigGearOf } from '@/features/racks/domain/rack-rig-gear.utils';
import { lookOf, planRigMerge } from '@/features/racks/domain/rack-rig-merge.utils';
import { doorLayout } from '@/features/racks/domain/rack-rig-door.utils';
import {
  bakeGroup,
  bakeSpinner,
  partPlace,
  rigMaterial,
} from '@/features/racks/presentation/rack-gear-bake.utils';
import {
  doorGeometry,
  frameMaterial,
  panelMaterial,
  perforationTexture,
} from '@/features/racks/presentation/rack-door-mesh.utils';
import { gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

const rack = rackItem('r');
const spec = CATALOG[rack.kind].rack!;
const front = gearItem('f', 'rg_switch_24', { rack: 'r', u: 3 });
const back = gearItem('b', 'rg_server_1u', { rack: 'r', u: 3, face: 'rear' });
const gear = rigGearOf([rack, front, back], 'r');
const plan = planRigMerge(spec, gear, { detail: 2, textures: 0, spin: false });

describe('bakeGroup', () => {
  it('merges every part of a group, of every piece, into one geometry in the rack frame', () => {
    const group = plan.groups.reduce((a, b) => (b.parts.length > a.parts.length ? b : a));
    const g = bakeGroup(group, gear, plan.poses, 1)!;
    expect(g).not.toBeNull();
    expect(g.getAttribute('position').count).toBeGreaterThan(group.parts.length * 8);
    g.computeBoundingBox();
    const box = g.boundingBox as Box3;
    // everything of the two pieces lies inside the rack's rails: row 3 on x, between the rear and the front plane on z
    expect(box.min.y).toBeGreaterThanOrEqual(spec.base + 2 * 0.04445 - 1e-6);
    expect(box.max.y).toBeLessThanOrEqual(spec.base + 3 * 0.04445 + 1e-6);
    expect(box.max.z).toBeLessThanOrEqual(spec.front + 0.004);
    expect(box.min.z).toBeGreaterThanOrEqual(spec.front - spec.depth - 0.004);
    g.dispose();
  });

  it('keeps the rear piece behind the front one: the same part lands at the rear plane, facing backwards', () => {
    const only = plan.groups.flatMap((g) => g.parts.map((p) => ({ g, p })));
    const rearDev = gear.findIndex((x) => x.id === 'b');
    expect(only.some(({ p }) => p.dev === rearDev)).toBe(true);
    const pose = plan.poses[rearDev]!;
    expect(pose.rot).toBe(180);
    const place = partPlace(pose, [0.01, 0.02, 0.03]);
    expect(place.pos[0]).toBeCloseTo(pose.x - 0.01, 9);
    expect(place.pos[2]).toBeCloseTo(pose.z - 0.03, 9);
    expect(place.yaw).toBeCloseTo(Math.PI, 9);
  });

  it('returns null for a group with nothing buildable in it', () => {
    expect(
      bakeGroup({ key: 'x', look: lookOf({ c: '#000000' }, 0), parts: [] }, gear, plan.poses, 0),
    ).toBeNull();
  });
});

describe('bakeSpinner', () => {
  it('bakes the blades of one fan around its pivot so turning the group turns the fan', () => {
    const fanGear = rigGearOf([rack, gearItem('fan', 'rg_fan_1u', { rack: 'r', u: 20 })], 'r');
    const fans = planRigMerge(spec, fanGear, { detail: 2, textures: 0, spin: true });
    expect(fans.spinners).toHaveLength(4);
    const parts = CATALOG['rg_fan_1u'].parts;
    for (const s of fans.spinners) {
      const g = bakeSpinner(s, parts, 1)!;
      g.computeBoundingBox();
      const box = g.boundingBox as Box3;
      expect((box.min.x + box.max.x) / 2).toBeCloseTo(0, 6); // centred on the pivot, not on the piece
      expect((box.min.y + box.max.y) / 2).toBeCloseTo(0, 6);
      expect(box.max.x - box.min.x).toBeLessThan(0.04); // one fan, not the whole panel
      g.dispose();
    }
  });
});

describe('rigMaterial', () => {
  it('shares one material per look and makes glass see-through', () => {
    const a = rigMaterial(lookOf({ c: '#334455' }, 0));
    expect(rigMaterial(lookOf({ c: '#334455' }, 0))).toBe(a);
    expect(rigMaterial(lookOf({ c: '#334455', glass: true }, 0))).not.toBe(a);
    expect(rigMaterial(lookOf({ c: '#334455', glass: true }, 0)).transparent).toBe(true);
    expect(a.transparent).toBe(false);
  });
});

describe('doorGeometry', () => {
  const layout = doorLayout(
    CATALOG['rk_cab_42u_800x1000'],
    CATALOG['rk_cab_42u_800x1000'].rack!,
    'front',
  )!;

  it('builds a frame and a panel once per size and shares them', () => {
    const a = doorGeometry(layout);
    expect(doorGeometry(layout)).toBe(a);
    a.frame.computeBoundingBox();
    const box = a.frame.boundingBox as Box3;
    expect(box.max.y).toBeCloseTo(layout.h, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
    // the leaf reaches from the hinge (x = 0) toward the middle
    expect(Math.sign((box.min.x + box.max.x) / 2)).toBe(layout.reach);
    expect(Math.abs(box.max.x - box.min.x)).toBeCloseTo(layout.w, 6);
  });

  it('repeats the perforation at its real size along the panel', () => {
    const { panel } = doorGeometry(layout);
    const uv = panel.getAttribute('uv');
    let max = 0;
    for (let i = 0; i < uv.count; i++) max = Math.max(max, uv.getX(i));
    expect(max).toBeGreaterThan(10); // dozens of tiles across a door, not one stretched
  });

  it('makes a solid door an opaque box and shares the materials of every rack', () => {
    const solid = doorGeometry({ ...layout, style: 'solid' });
    expect(solid.panel.getAttribute('normal')).toBeDefined();
    expect(frameMaterial()).toBe(frameMaterial());
    expect(panelMaterial('glass', true).transparent).toBe(true);
    expect(panelMaterial('solid', true).transparent).toBe(false);
    expect(panelMaterial('mesh', true)).not.toBe(panelMaterial('mesh', false));
    expect(panelMaterial('mesh', true).transparent).toBe(true);
    expect(panelMaterial('mesh', false).transparent).toBe(false);
  });

  it('has no canvas to draw the perforation on outside a browser', () => {
    expect(perforationTexture()).toBeNull();
  });
});
