import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { localPose, uBottom } from '@/features/racks/domain/rack-geometry.utils';
import { deviceAtPoint, pickOnRay } from '@/features/racks/domain/rack-pick.utils';
import { rigGearOf } from '@/features/racks/domain/rack-rig-gear.utils';
import { U_M } from '@/features/racks/domain/rack.model';
import { gearItem, rackItem } from './rack-core.fixture';

const rack = rackItem('r');
const spec = CATALOG[rack.kind].rack!;
const mini = rackItem('m', 'rk_mini_6u');
const miniSpec = CATALOG[mini.kind].rack!;

const server = gearItem('srv', 'rg_server_2u', { rack: 'r', u: 10 }); // rows 10 and 11
const sw = gearItem('sw', 'rg_switch_24', { rack: 'r', u: 3 });
const left = gearItem('hl', 'rg_switch_half_8', { rack: 'r', u: 20, slot: 0 });
const right = gearItem('hr', 'rg_switch_half_8', { rack: 'r', u: 20, slot: 1 });
const back = gearItem('bk', 'rg_server_1u', { rack: 'r', u: 3, face: 'rear' });
const pdu = gearItem('pdu', 'rg_pdu_0u_12', { rack: 'r', u: 0, slot: 1 });
const gear = rigGearOf([rack, server, sw, left, right, back, pdu], 'r');

/** The middle of row `u`, a little above its bottom. */
const mid = (u: number) => uBottom(spec, u) + U_M / 2;

describe('deviceAtPoint', () => {
  it('finds the piece whose row the point is in, on the face asked for', () => {
    expect(deviceAtPoint(spec, gear, 'front', 0, mid(3))).toBe('sw');
    expect(deviceAtPoint(spec, gear, 'rear', 0, mid(3))).toBe('bk'); // same row, the other face
    expect(deviceAtPoint(spec, gear, 'front', 0.1, mid(1))).toBeNull(); // empty row
  });

  it('answers for every row a tall piece covers and for no row beyond it', () => {
    expect(deviceAtPoint(spec, gear, 'front', 0, mid(10))).toBe('srv');
    expect(deviceAtPoint(spec, gear, 'front', 0, mid(11))).toBe('srv');
    expect(deviceAtPoint(spec, gear, 'front', 0, mid(12))).toBeNull();
    expect(deviceAtPoint(spec, gear, 'front', 0, mid(9))).toBeNull();
  });

  it('is exact at the edges of a row (rows start at the base and are 44.45 mm tall)', () => {
    expect(deviceAtPoint(spec, gear, 'front', 0, uBottom(spec, 3) + 0.0001)).toBe('sw');
    expect(deviceAtPoint(spec, gear, 'front', 0, uBottom(spec, 4) - 0.0001)).toBe('sw');
    expect(deviceAtPoint(spec, gear, 'front', 0, uBottom(spec, 4) + 0.0001)).toBeNull();
    expect(deviceAtPoint(spec, gear, 'front', 0, spec.base - 0.001)).toBeNull();
  });

  it('tells the two halves of a half width row apart, seen from the face', () => {
    expect(deviceAtPoint(spec, gear, 'front', -0.1, mid(20))).toBe('hl');
    expect(deviceAtPoint(spec, gear, 'front', 0.1, mid(20))).toBe('hr');
    expect(deviceAtPoint(spec, gear, 'front', 0.1, mid(21))).toBeNull();
  });

  it('flips left and right for a piece on the rear face', () => {
    const rearHalf = rigGearOf(
      [rack, gearItem('rl', 'rg_switch_half_8', { rack: 'r', u: 5, slot: 0, face: 'rear' })],
      'r',
    );
    // slot 0 is the left half seen from the rear, which is +x in the rack frame
    expect(deviceAtPoint(spec, rearHalf, 'rear', 0.1, mid(5))).toBe('rl');
    expect(deviceAtPoint(spec, rearHalf, 'rear', -0.1, mid(5))).toBeNull();
    const pose = localPose(spec, CATALOG['rg_switch_half_8'] as never, rearHalf[0].mount);
    expect(pose.x).toBeGreaterThan(0);
  });

  it('does not pick outside the rail opening', () => {
    expect(deviceAtPoint(spec, gear, 'front', 0.3, mid(3))).toBeNull();
    expect(deviceAtPoint(spec, gear, 'front', -0.3, mid(3))).toBeNull();
  });

  it('finds a vertical (0U) PDU on the rear face beside the rails, along its length', () => {
    const pose = localPose(spec, CATALOG['rg_pdu_0u_12'] as never, pdu.mount!);
    const def = CATALOG['rg_pdu_0u_12'];
    expect(deviceAtPoint(spec, gear, 'rear', pose.x, pose.y + def.h / 2)).toBe('pdu');
    expect(deviceAtPoint(spec, gear, 'front', pose.x, pose.y + def.h / 2)).toBeNull();
    expect(deviceAtPoint(spec, gear, 'rear', pose.x, pose.y + def.h + 0.2)).toBeNull();
    expect(deviceAtPoint(spec, gear, 'rear', pose.x + 0.3, pose.y + def.h / 2)).toBeNull();
  });

  it('uses the narrower rails of a 10 inch rack', () => {
    const items = rigGearOf([mini, gearItem('t', 'rg_switch_10_8', { rack: 'm', u: 2 })], 'm');
    expect(deviceAtPoint(miniSpec, items, 'front', 0, uBottom(miniSpec, 2) + 0.02)).toBe('t');
    expect(deviceAtPoint(miniSpec, items, 'front', 0.14, uBottom(miniSpec, 2) + 0.02)).toBeNull();
  });
});

describe('pickOnRay', () => {
  const z0 = spec.front;
  // a ray heading straight back (toward -z) from in front of the rack
  const fromFront = (x: number, y: number) => pickOnRay(spec, gear, [x, y, 5], [0, 0, -1]);
  const fromBack = (x: number, y: number) => pickOnRay(spec, gear, [x, y, -5], [0, 0, 1]);

  it('picks the piece on the face the ray meets first', () => {
    expect(fromFront(0, mid(3))).toBe('sw');
    expect(fromBack(0, mid(3))).toBe('bk');
  });

  it('looks through an empty row to the other face', () => {
    const only = rigGearOf([rack, back], 'r');
    expect(pickOnRay(spec, only, [0, mid(3), 5], [0, 0, -1])).toBe('bk');
    expect(pickOnRay(spec, rigGearOf([rack, sw], 'r'), [0, mid(3), -5], [0, 0, 1])).toBe('sw');
  });

  it('meets the plane at the point the ray reaches, also for a slanted ray', () => {
    // from above and in front at 35 degrees: the ray drops as it travels toward the plane
    const drop = Math.tan((35 * Math.PI) / 180);
    const dz = 3 - z0;
    const y = mid(10) + drop * dz;
    const hit = pickOnRay(
      spec,
      gear,
      [0, y, 3],
      [0, -Math.sin((35 * Math.PI) / 180), -Math.cos((35 * Math.PI) / 180)],
    );
    expect(hit).toBe('srv');
  });

  it('picks nothing for a ray parallel to the faces or one that has passed them', () => {
    expect(pickOnRay(spec, gear, [0, mid(3), 5], [1, 0, 0])).toBeNull();
    expect(pickOnRay(spec, gear, [0, mid(3), -5], [0, 0, -1])).toBeNull();
  });
});
