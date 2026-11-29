import { describe, expect, it } from 'vitest';
import { levelVisibility } from '@/features/scene3d/domain/level-visibility.utils';
import type { Level } from '@/features/plans/domain/plan.model';

const levels: Level[] = [
  { id: 'L2', name: 'Top', elevation: 6, height: 3 },
  { id: 'L0', name: 'Ground', elevation: 0, height: 3 },
  { id: 'L1', name: 'Middle', elevation: 3, height: 3 },
];

describe('levelVisibility', () => {
  it('sorts the storeys from the bottom up and names the active one', () => {
    const r = levelVisibility(levels, 'live', 'L1', 'all', false);
    expect(r.levels.map((l) => l.id)).toEqual(['L0', 'L1', 'L2']);
    expect(r.activeId).toBe('L1');
  });

  it('falls back to the first storey when the active id is unknown', () => {
    expect(levelVisibility(levels, 'live', 'nope', 'all', false).activeId).toBe('L0');
  });

  it('shows every storey in the live view set to all', () => {
    expect(levelVisibility(levels, 'live', 'L0', 'all', false).visible).toEqual({
      L0: true,
      L1: true,
      L2: true,
    });
  });

  it('shows the stack up to the active storey in the live view set to up-to', () => {
    expect(levelVisibility(levels, 'live', 'L1', 'upTo', false).visible).toEqual({
      L0: true,
      L1: true,
      L2: false,
    });
  });

  it('shows only the active storey in the live view set to only', () => {
    expect(levelVisibility(levels, 'live', 'L1', 'only', false).visible).toEqual({
      L0: false,
      L1: true,
      L2: false,
    });
  });

  it('shows the stack up to the active storey in every edit view, whatever the live setting', () => {
    for (const view of ['plan', 'furniture', 'ha'] as const)
      expect(levelVisibility(levels, view, 'L1', 'only', false).visible).toEqual({
        L0: true,
        L1: true,
        L2: false,
      });
  });

  it('shows everything to a walker', () => {
    expect(levelVisibility(levels, 'plan', 'L0', 'only', true).visible).toEqual({
      L0: true,
      L1: true,
      L2: true,
    });
  });
});
