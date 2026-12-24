import { describe, expect, it } from 'vitest';
import { canRotate, rotateItems, setTilt } from '@/features/plan-editor/domain/rotate-items.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const CHAIR = 'of_chair_ergo_black';
const plan = () =>
  makePlan({
    items: [
      makeItem({ id: 'a', kind: CHAIR, rot: 350 }),
      makeItem({ id: 'b', kind: CHAIR, rx: 30 }),
      makeItem({ id: 'lock', kind: CHAIR, locked: true }),
      makeItem({ id: 'lamp', kind: 'ceiling_light' }),
    ],
  });
const by = (p: Plan, id: string) => p.items.find((i) => i.id === id)!;

describe('rotateItems', () => {
  it('pitches and rolls about the item, normalised to [-180, 180)', () => {
    let p = rotateItems(plan(), ['a'], 'pitch', 15);
    expect(by(p, 'a').rx).toBe(15);
    p = rotateItems(p, ['a'], 'roll', -200);
    expect(by(p, 'a').rz).toBe(160);
    p = rotateItems(p, ['a'], 'pitch', 170);
    expect(by(p, 'a').rx).toBe(-175);
  });

  it('drops the field when the piece is upright again, so the saved piece does not grow', () => {
    const p = rotateItems(plan(), ['b'], 'pitch', -30);
    expect('rx' in by(p, 'b')).toBe(false);
  });

  it('turns yaw as before, wrapped to 0..360', () => {
    expect(by(rotateItems(plan(), ['a'], 'yaw', 15), 'a').rot).toBe(5);
    expect(by(rotateItems(plan(), ['a'], 'yaw', -360), 'a').rot).toBe(350);
  });

  it('turns several at once and leaves locked pieces and kinds that cannot tilt alone', () => {
    const before = plan();
    const p = rotateItems(before, ['a', 'b', 'lock', 'lamp'], 'roll', 15);
    expect(by(p, 'a').rz).toBe(15);
    expect(by(p, 'b').rz).toBe(15);
    expect(by(p, 'lock')).toBe(by(before, 'lock'));
    expect(by(p, 'lamp')).toBe(by(before, 'lamp'));
  });

  it('keeps yaw for a ceiling light, and the same plan when nothing changes', () => {
    const before = plan();
    expect(by(rotateItems(before, ['lamp'], 'yaw', 90), 'lamp').rot).toBe(90);
    expect(rotateItems(before, ['lamp'], 'pitch', 15)).toBe(before);
    expect(rotateItems(before, ['a'], 'pitch', 0)).toBe(before);
    expect(rotateItems(before, [], 'pitch', 15)).toBe(before);
  });

  it('does not touch the input plan', () => {
    const before = plan();
    const snapshot = JSON.stringify(before);
    rotateItems(before, ['a', 'b'], 'pitch', 90);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe('setTilt and canRotate', () => {
  it('sets absolute angles and 0 clears them', () => {
    let p = setTilt(plan(), ['a', 'b'], { rx: 45, rz: -10 });
    expect([by(p, 'a').rx, by(p, 'a').rz, by(p, 'b').rx]).toEqual([45, -10, 45]);
    p = setTilt(p, ['a', 'b'], { rx: 0, rz: 0 });
    expect('rx' in by(p, 'a') || 'rz' in by(p, 'a') || 'rx' in by(p, 'b')).toBe(false);
  });

  it('only sets what it is given', () => {
    const p = setTilt(plan(), ['b'], { rz: 5 });
    expect(by(p, 'b')).toMatchObject({ rx: 30, rz: 5 });
  });

  it('knows what can turn on which axis', () => {
    expect(canRotate(makeItem({ kind: CHAIR }), 'pitch')).toBe(true);
    expect(canRotate(makeItem({ kind: CHAIR, locked: true }), 'yaw')).toBe(false);
    expect(canRotate(makeItem({ kind: 'ceiling_light' }), 'roll')).toBe(false);
    expect(canRotate(makeItem({ kind: 'ceiling_light' }), 'yaw')).toBe(true);
  });
});
