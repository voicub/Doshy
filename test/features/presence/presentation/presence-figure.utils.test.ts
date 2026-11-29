import { describe, expect, it } from 'vitest';
import {
  FIG_H,
  discGeometry,
  figureGeometry,
} from '@/features/presence/presentation/presence-figure.utils';

describe('presence figure geometry', () => {
  it('stands on the floor and is as tall as the figure height', () => {
    const g = figureGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0, 6);
    expect(g.boundingBox!.max.y).toBeCloseTo(FIG_H, 6);
  });

  it('is one geometry shared by every person', () => {
    expect(figureGeometry()).toBe(figureGeometry());
    expect(discGeometry()).toBe(discGeometry());
  });

  it('the disc lies flat on the floor', () => {
    const g = discGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y - g.boundingBox!.min.y).toBeCloseTo(0, 6);
  });
});
