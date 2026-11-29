import { describe, expect, it } from 'vitest';
import { FLOOR_COLORS } from '@/features/plans/domain/floor-colors.utils';
import { FLOOR_KINDS, FLOORS } from '@/features/polyhaven/domain/materials.utils';

describe('FLOOR_COLORS', () => {
  it('has the default tint of every floor kind', () => {
    expect(Object.keys(FLOOR_COLORS).sort()).toEqual([...FLOOR_KINDS].sort());
    for (const kind of FLOOR_KINDS) expect(FLOOR_COLORS[kind]).toBe(FLOORS[kind].color);
  });
});
