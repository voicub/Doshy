import { describe, expect, it } from 'vitest';
import { applyXform } from '@/features/floor-import/domain/import-geom.utils';
import {
  placeAt,
  squareUpTurn,
  toMetres,
  twoPointMatch,
} from '@/features/floor-import/domain/import-align.utils';
import { bearingFromDial, bearingFromLine } from '@/features/floor-import/domain/north.utils';
import { guessUnit } from '@/features/floor-import/domain/import-units.utils';
import { box, flat, seg } from '@test/features/floor-import/domain/floor-import.fixture';

describe('twoPointMatch', () => {
  it('carries both clicked points onto their plan points', () => {
    const [a1, a2, b1, b2] = [
      { x: 1, y: 1 },
      { x: 4, y: 1 },
      { x: 10, y: 10 },
      { x: 10, y: 13 },
    ];
    const t = twoPointMatch(a1, a2, b1, b2);
    expect(t).not.toBeNull();
    const [p, q] = [applyXform(t!, a1), applyXform(t!, a2)];
    expect(p.x).toBeCloseTo(10, 9);
    expect(p.y).toBeCloseTo(10, 9);
    expect(q.x).toBeCloseTo(10, 9);
    expect(q.y).toBeCloseTo(13, 9);
  });

  it('rescales only when asked, and refuses coinciding points', () => {
    const t = twoPointMatch({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 0 }, { x: 4, y: 0 }, true);
    expect(t?.scale).toBeCloseTo(2, 9);
    expect(
      twoPointMatch({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 0 }, { x: 4, y: 0 })?.scale,
    ).toBe(1);
    expect(
      twoPointMatch({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toBeNull();
  });
});

describe('placing a drawing', () => {
  it('converts the unit and can rescale to a known real length', () => {
    const mm = {
      ...flat(),
      walls: flat().walls.map((w) => ({
        a: { x: w.a.x * 1000, y: w.a.y * 1000 },
        b: { x: w.b.x * 1000, y: w.b.y * 1000 },
      })),
    };
    const m = toMetres(mm, 'mm');
    expect(Math.max(...m.walls.flatMap((w) => [w.a.x, w.b.x]))).toBeCloseTo(10, 9);
    const fitted = toMetres(mm, 'mm', 20);
    expect(Math.max(...fitted.walls.flatMap((w) => [w.a.x, w.b.x]))).toBeCloseTo(20, 9);
  });

  it('puts the middle of the walls on the chosen point', () => {
    const m = placeAt({ ...flat() }, { x: 50, y: 20 });
    const xs = m.walls.flatMap((w) => [w.a.x, w.b.x]);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(50, 9);
  });

  it('finds the turn that squares a skewed drawing', () => {
    const skew = {
      walls: box(0, 0, 6, 4).map((w) => ({
        a: { x: w.a.x * 0.9 - w.a.y * 0.4359, y: w.a.x * 0.4359 + w.a.y * 0.9 },
        b: { x: w.b.x * 0.9 - w.b.y * 0.4359, y: w.b.x * 0.4359 + w.b.y * 0.9 },
      })),
    };
    expect(Math.abs(squareUpTurn(skew))).toBeCloseTo(25.8, 0);
    expect(squareUpTurn({ walls: [seg(0, 0, 5, 0)] }) + 0).toBe(0);
  });

  it('guesses the unit that puts a flat between 2 and 120 m', () => {
    expect(guessUnit(12)).toBe('m');
    expect(guessUnit(12000)).toBe('cm');
    expect(guessUnit(0)).toBe('m');
  });
});

describe('north', () => {
  it('keeps the bearing when the clicked line points straight up and that is north', () => {
    expect(bearingFromLine({ x: 0, y: 5 }, { x: 0, y: 0 }, 0)).toBe(0);
  });

  it('turns the plan when the line that points north is drawn to the right', () => {
    expect(bearingFromLine({ x: 0, y: 0 }, { x: 5, y: 0 }, 0)).toBe(270);
    expect(bearingFromLine({ x: 0, y: 0 }, { x: 5, y: 0 }, 90)).toBe(0);
    expect(bearingFromLine({ x: 1, y: 1 }, { x: 1, y: 1 }, 0)).toBeNull();
  });

  it('reads a dial: the needle shows where north is', () => {
    expect(bearingFromDial({ x: 0, y: 0 }, { x: 0, y: -1 })).toBe(0);
    expect(bearingFromDial({ x: 0, y: 0 }, { x: 1, y: 0 })).toBe(270);
    expect(bearingFromDial({ x: 0, y: 0 }, { x: 0, y: 1 })).toBe(180);
  });
});
