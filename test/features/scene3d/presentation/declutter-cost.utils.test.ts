import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { record } from '@/features/scene3d/presentation/declutter-cost.utils';

type Probe = {
  avg: number;
  max: number;
  last: number;
  moving: number;
  engine: number;
  markers: number;
  zoom: number;
};
const probe = () =>
  (globalThis as { window?: { __declutter?: Probe } }).window?.__declutter as Probe;

beforeEach(() => vi.stubGlobal('window', {}));
afterEach(() => vi.unstubAllGlobals());

describe('record', () => {
  it('publishes the mean, the worst and the last frame cost with the marker count and zoom', () => {
    record(1, 5, 80, false, 0);
    record(3, 6, 90, false, 0);
    expect(probe()).toMatchObject({ last: 3, max: 3, markers: 6, zoom: 90 });
    expect(probe().avg).toBeCloseTo(2, 5);
  });

  it('averages the frames where something moved, and their layout alone, apart from the idle ones', () => {
    record(1, 1, 1, false, 0);
    record(4, 1, 1, true, 2);
    record(6, 1, 1, true, 4);
    expect(probe().moving).toBeCloseTo(5, 5);
    expect(probe().engine).toBeCloseTo(3, 5);
  });

  it('keeps only the last 120 frames', () => {
    for (let i = 0; i < 200; i++) record(100, 1, 1, false, 0);
    for (let i = 0; i < 120; i++) record(1, 1, 1, false, 0);
    expect(probe().max).toBe(1);
  });
});
