import { describe, expect, it } from 'vitest';
import {
  NO_DATA,
  colorOf,
  paintLevel,
  positionOf,
  type PaintArgs,
} from '@/features/thermal/domain/room-paint.utils';
import { paletteColor } from '@/features/live/domain/heatmap-palette.utils';
import { WALL_H } from '@/features/plans/domain/geometry.utils';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

describe('positionOf', () => {
  it('is linear for most metrics', () => {
    expect(positionOf('temperature', 18, [18, 26])).toBe(0);
    expect(positionOf('temperature', 22, [18, 26])).toBe(0.5);
    expect(positionOf('co2', 1500, [400, 1500])).toBe(1);
  });

  it('does not clamp outside the range', () => {
    expect(positionOf('temperature', 30, [18, 26])).toBeGreaterThan(1);
    expect(positionOf('temperature', 10, [18, 26])).toBeLessThan(0);
  });

  it('is the middle for an empty range', () => {
    expect(positionOf('temperature', 22, [20, 20])).toBe(0.5);
    expect(positionOf('power', 5, [10, 0])).toBe(0.5);
  });

  it('puts light on a log scale', () => {
    expect(positionOf('light', 0, [0, 1000])).toBe(0);
    expect(positionOf('light', 1000, [0, 1000])).toBeCloseTo(1, 9);
    expect(positionOf('light', Math.sqrt(1001) - 1, [0, 1000])).toBeCloseTo(0.5, 9);
    // linear would give 0.1 for 100 lx, the log scale places it far higher
    expect(positionOf('light', 100, [0, 1000])).toBeGreaterThan(0.6);
  });
});

describe('colorOf', () => {
  it('is the no data grey for null, undefined and non finite values', () => {
    for (const v of [null, undefined, NaN, Infinity])
      expect(colorOf('temperature', v, [18, 26], 'viridis')).toEqual(NO_DATA);
  });

  it('is the palette colour at the value position', () => {
    expect(colorOf('temperature', 18, [18, 26], 'turbo')).toEqual(paletteColor('turbo', 0));
    expect(colorOf('temperature', 22, [18, 26], 'viridis')).toEqual(paletteColor('viridis', 0.5));
    expect(colorOf('temperature', 99, [18, 26], 'viridis')).toEqual(paletteColor('viridis', 1));
  });
});

describe('paintLevel', () => {
  const plan = makePlan({
    levels: [
      { id: 'L0', name: 'Ground', elevation: 0, height: 2.6 },
      { id: 'L1', name: 'Upstairs', elevation: 2.6, height: 2.6 },
    ],
    rooms: [
      makeRoom({ id: 'a', name: 'Hall', level: 'L0' }),
      makeRoom({ id: 'a2', name: 'Nook', x: 0, y: 3, w: 1, h: 1, parent: 'a', level: 'L0' }),
      makeRoom({ id: 'g', name: 'Garden', x: 10, w: 4, h: 4, floor: 'grass', level: 'L0' }),
      makeRoom({ id: 'u', name: 'Bedroom', level: 'L1' }),
    ],
  });
  const args = (over: Partial<PaintArgs> = {}): PaintArgs => ({
    plan,
    levelId: 'L0',
    values: { a: 22, u: 22, g: 22 },
    metric: 'temperature',
    range: [18, 26],
    palette: 'viridis',
    volume: false,
    ...over,
  });

  it('paints the rooms of one level only, folding alcoves in and skipping outdoor floors', () => {
    const out = paintLevel(args());
    expect(out).toHaveLength(1);
    expect(out[0].rects).toHaveLength(2); // the room and its alcove
    expect(paintLevel(args({ levelId: 'L1' }))).toHaveLength(1);
  });

  it('colours a room by its value, flat when not a volume', () => {
    const [r] = paintLevel(args());
    expect(r.bottom).toEqual(paletteColor('viridis', 0.5));
    expect(r.top).toEqual(r.bottom);
    expect(r.height).toBe(WALL_H);
  });

  it('paints a room without a value grey', () => {
    expect(paintLevel(args({ values: {} }))[0].bottom).toEqual(NO_DATA);
    expect(paintLevel(args({ values: { a: null } }))[0].top).toEqual(NO_DATA);
  });

  it('gives a temperature volume a warmer ceiling than floor', () => {
    const [r] = paintLevel(args({ volume: true, values: { a: 22 } }));
    expect(r.top).not.toEqual(r.bottom);
    expect(r.bottom).toEqual(colorOf('temperature', 22 - (0.5 * WALL_H) / 2, [18, 26], 'viridis'));
    expect(r.top).toEqual(colorOf('temperature', 22 + (0.5 * WALL_H) / 2, [18, 26], 'viridis'));
  });

  it('makes the ceiling of a room meet the floor of the room above at the mean', () => {
    const lower = paintLevel(args({ volume: true, values: { a: 20, u: 22 } }))[0];
    const upper = paintLevel(args({ volume: true, levelId: 'L1', values: { a: 20, u: 22 } }))[0];
    const slab = colorOf('temperature', 21, [18, 26], 'viridis');
    expect(lower.top).toEqual(slab);
    expect(upper.bottom).toEqual(slab);
  });

  it('does not stratify other metrics or flat washes', () => {
    const co2 = paintLevel(
      args({ volume: true, metric: 'co2', range: [400, 1500], values: { a: 900 } }),
    )[0];
    expect(co2.top).toEqual(co2.bottom);
    const flat = paintLevel(args({ volume: false, values: { a: 20, u: 22 } }))[0];
    expect(flat.top).toEqual(flat.bottom);
  });
});
