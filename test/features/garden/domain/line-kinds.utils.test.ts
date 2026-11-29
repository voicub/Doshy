import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  LIGHT_KINDS,
  LINE_FAMILIES,
  PATH_KINDS,
  lightKindOf,
  pathFields,
  pathKindOf,
} from '@/features/garden/domain/line-kinds.utils';
import { FLOORS } from '@/features/polyhaven/domain/materials.utils';

const kind = (id: string) => {
  const k = pathKindOf(id);
  if (!k) throw new Error(id);
  return k;
};

describe('the menu of line kinds', () => {
  it('has unique ids and a family for every kind', () => {
    const ids = [...PATH_KINDS, ...LIGHT_KINDS].map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    const families = LINE_FAMILIES.map((f) => f.id);
    for (const k of [...PATH_KINDS, ...LIGHT_KINDS]) expect(families).toContain(k.family);
  });

  it('only uses surfaces and catalog lamps that exist, with a default inside its own range', () => {
    for (const k of PATH_KINDS) {
      expect(FLOORS[k.look.kind]).toBeDefined();
      expect(k.look.width).toBeGreaterThanOrEqual(k.look.min);
      expect(k.look.width).toBeLessThanOrEqual(k.look.max);
    }
    for (const k of LIGHT_KINDS) {
      expect(CATALOG[k.item]).toBeDefined();
      expect(k.spacing).toBeGreaterThanOrEqual(k.min);
      expect(k.spacing).toBeLessThanOrEqual(k.max);
    }
  });

  it('finds a kind by id and answers undefined for an unknown one', () => {
    expect(pathKindOf('road_street')?.family).toBe('road');
    expect(lightKindOf('light_festoon')?.span).toBe(true);
    expect(pathKindOf('nope')).toBeUndefined();
    expect(lightKindOf('nope')).toBeUndefined();
  });
});

describe('pathFields', () => {
  it('carries only the options a kind sets', () => {
    expect(pathFields(kind('road_gravel'))).toEqual({
      kind: 'gravel',
      width: 3,
      ends: 'flat',
    });
    expect(pathFields(kind('road_street'))).toMatchObject({
      marks: 'dashed',
      pavement: 'both',
      ends: 'flat',
    });
  });

  it('clamps the width to the kind range', () => {
    expect(pathFields(kind('walk_paved'), 99).width).toBe(3);
    expect(pathFields(kind('walk_paved'), 0.01).width).toBe(0.6);
  });

  it('leaves out a pavement of none and marks stepping stones', () => {
    expect(pathFields(kind('road_cobble'))).not.toHaveProperty('pavement');
    expect(pathFields(kind('walk_stones')).stones).toBe(true);
  });
});
