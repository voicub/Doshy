import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  gearDefOf,
  gearHeight,
  localPose,
  maskOf,
  rackDefOf,
  uAtHeight,
  uBottom,
  widthFits,
  worldPose,
} from '@/features/racks/domain/rack-geometry.utils';
import { U_GAP_M, U_M } from '@/features/racks/domain/rack.model';
import { rackItem } from './rack-core.fixture';

const CAB = rackDefOf('rk_cab_42u_800x1000')!;
const MINI = rackDefOf('rk_mini_6u')!;

describe('rack units', () => {
  it('is 44.45 mm per U and a piece is a hair shorter than its U', () => {
    expect(U_M).toBeCloseTo(0.04445, 6);
    expect(gearHeight(1)).toBeCloseTo(0.04365, 5);
    expect(gearHeight(2)).toBeCloseTo(2 * U_M - U_GAP_M, 5);
  });

  it('counts rows from the bottom above the plinth and finds a row by height', () => {
    expect(uBottom(CAB.rack, 1)).toBe(CAB.rack.base);
    expect(uBottom(CAB.rack, 42) + U_M).toBeCloseTo(CAB.rack.base + 42 * U_M, 9);
    expect(uAtHeight(CAB.rack, CAB.rack.base + 0.001)).toBe(1);
    expect(uAtHeight(CAB.rack, CAB.rack.base + 5 * U_M + 0.001)).toBe(6);
    expect(uAtHeight(CAB.rack, 0)).toBeLessThan(1);
  });

  it('sizes every rack kind from its rows: height = base + rows * U + top', () => {
    const racks = Object.values(CATALOG).filter((d) => d.rack);
    expect(racks.length).toBeGreaterThan(15);
    for (const d of racks) {
      const r = d.rack!;
      expect(d.h).toBeCloseTo(r.base + r.u * U_M + r.top, 3);
    }
  });

  it('sizes equipment as its U, with the real face widths', () => {
    const gear = Object.values(CATALOG).filter((d) => d.gear && d.gear.u > 0);
    expect(gear.length).toBeGreaterThan(30);
    for (const d of gear) {
      expect(d.h).toBeCloseTo(gearHeight(d.gear!.u), 3);
      expect(d.w).toBeCloseTo({ '19': 0.4826, '10': 0.254, half: 0.2413 }[d.gear!.width], 4);
    }
  });
});

describe('where a piece sits in its rack', () => {
  const server = gearDefOf('rg_server_1u')!;

  it('puts a front piece flush with the front rail plane and its body behind', () => {
    const p = localPose(CAB.rack, server, { rack: 'r', u: 1 });
    expect(p.z + server.d / 2).toBeCloseTo(CAB.rack.front, 6);
    expect(p.x).toBe(0);
    expect(p.y).toBeCloseTo(CAB.rack.base + U_GAP_M / 2, 6);
    expect(p.rot).toBe(0);
  });

  it('turns a rear piece to face backwards against the rear rail plane', () => {
    const p = localPose(CAB.rack, server, { rack: 'r', u: 3, face: 'rear' });
    expect(p.rot).toBe(180);
    expect(p.z - server.d / 2).toBeCloseTo(CAB.rack.front - CAB.rack.depth, 6);
  });

  it('shares a row between two half width pieces, left and right as seen from the face', () => {
    const half = gearDefOf('rg_switch_half_8')!;
    const l = localPose(CAB.rack, half, { rack: 'r', u: 2, slot: 0 });
    const r = localPose(CAB.rack, half, { rack: 'r', u: 2, slot: 1 });
    expect(l.x).toBeLessThan(0);
    expect(r.x).toBeCloseTo(-l.x, 6);
    expect(maskOf(half.gear, { slot: 0 })).toBe(1);
    expect(maskOf(half.gear, { slot: 1 })).toBe(2);
    expect(maskOf(server.gear, {})).toBe(3);
    // seen from the back the left half is on the other side
    expect(localPose(CAB.rack, half, { rack: 'r', u: 2, slot: 0, face: 'rear' }).x).toBeGreaterThan(
      0,
    );
  });

  it('stands a vertical PDU beside the rails at the rear, centred on the frame height', () => {
    const pdu = gearDefOf('rg_pdu_0u_12')!;
    const p = localPose(CAB.rack, pdu, { rack: 'r', u: 0, slot: 1 });
    expect(p.x).toBeGreaterThan(0.2413);
    expect(p.z).toBeLessThan(CAB.rack.front - CAB.rack.depth + 0.2);
    expect(p.y + pdu.h).toBeLessThanOrEqual(CAB.rack.base + CAB.rack.u * U_M + 0.001);
  });

  it('carries equipment with a rack that is turned and lifted', () => {
    const rack = rackItem('r', 'rk_cab_42u_800x1000', 5, 5, 90, { elev: 0.1 });
    const p = worldPose(rack, { x: 0, y: 1, z: 0.4, rot: 0 });
    // turned 90 degrees clockwise: local +z (front) points to plan -x
    expect(p.x).toBeCloseTo(5 - 0.4, 3);
    expect(p.y).toBeCloseTo(5, 3);
    expect(p.rot).toBe(90);
    expect(p.elev).toBeCloseTo(1.1, 4);
  });

  it('fits widths: 19 inch needs a 19 inch rack, 10 inch goes in either, halves only on 19', () => {
    expect(widthFits('19', '19')).toBe(true);
    expect(widthFits('10', '19')).toBe(false);
    expect(widthFits('10', '10')).toBe(true);
    expect(widthFits('19', '10')).toBe(true);
    expect(widthFits('10', 'half')).toBe(false);
    expect(MINI.rack.width).toBe('10');
  });
});
