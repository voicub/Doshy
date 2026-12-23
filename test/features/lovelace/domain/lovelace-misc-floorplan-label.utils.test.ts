import { describe, expect, it } from 'vitest';
import { clearLabel } from '@/features/lovelace/domain/lovelace-misc-floorplan-label.utils';

const plan = { width: 1000, height: 600 };
const label = { w: 80, h: 30 };

describe('clearLabel', () => {
  it('leaves a label that no marker covers', () => {
    const at = { x: 500, y: 300 };
    const far = [{ x: 100, y: 100, halfW: 12, halfH: 12 }];
    expect(clearLabel(at, label, far, plan, 0.5)).toEqual(at);
  });

  it('moves a covered label above the marker', () => {
    const at = { x: 500, y: 300 };
    const under = [{ x: 500, y: 300, halfW: 12, halfH: 12 }];
    const moved = clearLabel(at, label, under, plan, 0.5);
    expect(moved?.x).toBe(500);
    expect(moved?.y).toBeLessThan(300);
  });

  it('keeps the label inside the plan', () => {
    const at = { x: 500, y: 10 };
    const under = [{ x: 500, y: 10, halfW: 12, halfH: 12 }];
    const moved = clearLabel(at, label, under, plan, 0.5);
    expect(moved?.y).toBeGreaterThan(10);
  });

  it('gives no spot when the label cannot be placed clear of the markers', () => {
    const tiny = { width: 100, height: 40 };
    const under = [{ x: 50, y: 20, halfW: 12, halfH: 12 }];
    expect(clearLabel({ x: 50, y: 20 }, label, under, tiny, 1)).toBeNull();
  });
});
