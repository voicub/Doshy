import { describe, expect, it } from 'vitest';
import {
  CELL,
  cellOf,
  cellPt,
  isDockKind,
  isVacuumKind,
  nearestFree,
  reachable,
  type Grid,
} from '@/features/ambient/domain/vacuum-grid.utils';

/** A grid from rows of text: `.` is free floor, `#` is blocked. */
function gridOf(rows: string[]): Grid {
  const ny = rows.length;
  const nx = rows[0].length;
  const free = new Uint8Array(nx * ny);
  rows.forEach((row, j) => [...row].forEach((ch, i) => (free[j * nx + i] = ch === '.' ? 1 : 0)));
  return {
    x0: 0,
    y0: 0,
    nx,
    ny,
    free,
    walk: free.slice(),
    raw: new Uint8Array(nx * ny),
    door: new Uint8Array(nx * ny),
  };
}

describe('vacuum kinds', () => {
  it('tells a robot from its dock', () => {
    expect(isVacuumKind('ap_robot_vacuum')).toBe(true);
    expect(isVacuumKind('ap_robot_vacuum_dock')).toBe(false);
    expect(isVacuumKind('ap_fridge')).toBe(false);
    expect(isDockKind('ap_robot_dock')).toBe(true);
  });
});

describe('cells and points', () => {
  const g = gridOf(['....', '....']);

  it('the centre of a cell is in that cell', () => {
    for (let c = 0; c < g.nx * g.ny; c++) expect(cellOf(g, cellPt(g, c))).toBe(c);
  });

  it('a point outside the grid has no cell', () => {
    expect(cellOf(g, { x: -0.01, y: 0 })).toBe(-1);
    expect(cellOf(g, { x: g.nx * CELL + 0.01, y: 0 })).toBe(-1);
    expect(cellOf(g, { x: 0, y: g.ny * CELL })).toBe(-1);
  });
});

describe('nearestFree', () => {
  const g = gridOf(['.#...', '.#...', '.....']);

  it('returns the cell under a free point', () => {
    expect(nearestFree(g, cellPt(g, 2))).toBe(2);
  });

  it('moves a blocked point to the closest free cell', () => {
    const blocked = 1; // row 0, column 1
    const found = nearestFree(g, cellPt(g, blocked));
    expect(found).toBeGreaterThanOrEqual(0);
    expect(g.free[found]).toBe(1);
    const a = cellPt(g, blocked);
    const b = cellPt(g, found);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(CELL, 6);
  });

  it('gives up beyond the reach', () => {
    const wall = gridOf(['####', '####', '####']);
    expect(nearestFree(wall, { x: 0.1, y: 0.1 })).toBe(-1);
  });
});

describe('reachable', () => {
  it('stops at a wall and keeps the cells joined only diagonally out', () => {
    const g = gridOf(['..#..', '..#..', '..#..']);
    const seen = reachable(g, cellPt(g, 0));
    expect(seen[0]).toBe(1);
    expect(seen[1]).toBe(1);
    expect(seen[3]).toBe(0);
    expect(seen[4]).toBe(0);
  });

  it('is empty when the start has no free floor within reach', () => {
    const g = gridOf(['####']);
    expect([...reachable(g, { x: 0.05, y: 0.02 })].every((v) => v === 0)).toBe(true);
  });
});
