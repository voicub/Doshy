import { describe, expect, it } from 'vitest';
import { floorFill, wallFill } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { FLOOR_KINDS, WALL_STYLES } from '@/features/polyhaven/domain/materials.utils';

describe('floorFill', () => {
  it('draws a floor as the drafting pattern of its kind', () => {
    expect(floorFill('wood')).toBe('url(#bp-floor-wood)');
    expect(floorFill('tile')).toBe('url(#bp-floor-tile)');
  });

  it('leaves a carpet unfilled', () => {
    expect(floorFill('carpet')).toBe('none');
  });

  it('gives every floor kind a fill', () => {
    for (const k of FLOOR_KINDS) expect(floorFill(k)).toMatch(/^(none|url\(#bp-floor-.+\))$/);
  });
});

describe('wallFill', () => {
  it('shares one hatch between plain paint and plaster', () => {
    expect(wallFill('paint')).toBe(wallFill('plaster'));
    expect(wallFill('plaster')).toBe('url(#bp-wall)');
  });

  it('shares a hatch between the brick variants', () => {
    expect(wallFill('redbrick')).toBe(wallFill('brick'));
    expect(wallFill('whitebrick')).toBe(wallFill('brick'));
  });

  it('hatches glass, stone and concrete differently', () => {
    const hatches = new Set([wallFill('glass'), wallFill('stone'), wallFill('concrete')]);
    expect(hatches.size).toBe(3);
  });

  it('has a hatch for every wall style the catalogue knows', () => {
    for (const s of WALL_STYLES) expect(wallFill(s)).toMatch(/^url\(#bp-wall[a-z-]*\)$/);
  });
});
