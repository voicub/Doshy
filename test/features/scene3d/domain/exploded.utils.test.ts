import { describe, expect, it } from 'vitest';
import {
  EXPLODE_RATE,
  LAYER_LIFT,
  LEVEL_GAP,
  ROOF_GAP,
  explodedTags,
  focusRange,
  focusShows,
  layerLabel,
  layerLift,
  levelLift,
  modeFor,
  stepToward,
  totalLift,
} from '@/features/scene3d/domain/exploded.utils';

const THREE = [
  { id: 'L0', name: 'Ground' },
  { id: 'L1', name: 'First' },
  { id: 'L2', name: 'Attic' },
];

describe('lifts per storey and layer', () => {
  it('Levels: storeys rise by one gap each, only the roof leaves the top storey', () => {
    expect([0, 1, 2].map((i) => levelLift('levels', i))).toEqual([0, LEVEL_GAP, 2 * LEVEL_GAP]);
    expect(layerLift('levels', 'floor')).toBe(0);
    expect(layerLift('levels', 'walls')).toBe(0);
    expect(layerLift('levels', 'roof')).toBe(ROOF_GAP);
  });

  it('Layers: floor stays, then furniture, walls and roof rise in that order', () => {
    const l = (['floor', 'furniture', 'walls', 'roof'] as const).map((x) => layerLift('layers', x));

    expect(l[0]).toBe(0);
    expect([...l].sort((a, b) => a - b)).toEqual(l);
    expect(new Set(l).size).toBe(4);
  });

  it('Layers: the next storey starts above the roof layer of the one below', () => {
    expect(levelLift('layers', 1)).toBe(LAYER_LIFT.roof);
    expect(levelLift('layers', 2)).toBe(2 * LAYER_LIFT.roof);
  });

  it('a plan with one storey is shown in Layers whatever was chosen', () => {
    expect(modeFor('levels', 1)).toBe('layers');
    expect(modeFor('levels', 2)).toBe('levels');
  });
});

describe('totalLift (what the camera frames)', () => {
  it('is 0 when assembled and grows linearly with the amount', () => {
    expect(totalLift('levels', 3, 0)).toBe(0);
    expect(totalLift('levels', 3, 1)).toBeCloseTo(2 * LEVEL_GAP + ROOF_GAP);
    expect(totalLift('levels', 3, 0.5)).toBeCloseTo((2 * LEVEL_GAP + ROOF_GAP) / 2);
  });

  it('one storey: the roof layer height in Layers, as Levels falls back to it', () => {
    expect(totalLift('layers', 1, 1)).toBe(LAYER_LIFT.roof);
    expect(totalLift('levels', 1, 1)).toBe(LAYER_LIFT.roof);
  });

  it('Layers over several storeys stacks one roof height per storey', () => {
    expect(totalLift('layers', 3, 1)).toBeCloseTo(3 * LAYER_LIFT.roof);
  });
});

describe('stepToward (the easing)', () => {
  it('moves toward the target without overshooting', () => {
    let v = 0;
    for (let i = 0; i < 20; i++) {
      const n = stepToward(v, 1, 1 / 60, false);
      expect(n).toBeGreaterThan(v);
      expect(n).toBeLessThanOrEqual(1);
      v = n;
    }
  });

  it('settles exactly on the target in about a second', () => {
    let v = 0;
    for (let i = 0; i < 90; i++) v = stepToward(v, 1, 1 / 60, false);

    expect(v).toBe(1);
  });

  it('gives the same picture at 30 and 60 frames a second', () => {
    let a = 0;
    let b = 0;
    for (let i = 0; i < 30; i++) a = stepToward(a, 1, 1 / 30, false);
    for (let i = 0; i < 60; i++) b = stepToward(b, 1, 1 / 60, false);

    expect(a).toBeCloseTo(b, 6);
    expect(1 - Math.exp(-EXPLODE_RATE)).toBeCloseTo(a, 6);
  });

  it('eases back down as well', () => {
    expect(stepToward(1, 0, 0.1, false)).toBeLessThan(1);
  });

  it('jumps when motion is reduced', () => {
    expect(stepToward(0, 0.7, 1 / 60, true)).toBe(0.7);
  });

  it('a frame that came very late does not eat the whole move', () => {
    expect(stepToward(0, 1, 5, false)).toBeLessThan(0.45);
  });

  it('a broken frame time lands on the target instead of NaN', () => {
    expect(stepToward(0.2, 1, Number.NaN, false)).toBe(1);
  });
});

describe('explodedTags', () => {
  it('Levels: one per storey, by its name; the key is the level id', () => {
    expect(explodedTags('levels', THREE).map((t) => [t.key, t.label])).toEqual([
      ['L0', 'Ground'],
      ['L1', 'First'],
      ['L2', 'Attic'],
    ]);
  });

  it('Layers on one storey: the four layers, the top one called Ceiling without a roof', () => {
    const tags = explodedTags('layers', [{ id: 'L0', name: 'Ground' }], false);

    expect(tags.map((t) => t.label)).toEqual(['Floor', 'Furniture', 'Walls', 'Ceiling']);
    expect(tags.map((t) => t.key)).toEqual(['floor', 'furniture', 'walls', 'roof']);
  });

  it('Layers on several storeys: the storey name in front, the roof only on the top one', () => {
    const tags = explodedTags('layers', THREE);

    expect(tags).toHaveLength(3 * 3 + 1);
    expect(tags[0].label).toBe('Ground floor');
    expect(tags.filter((t) => t.layer === 'roof').map((t) => t.level)).toEqual(['L2']);
    expect(tags.at(-1)?.label).toBe('Attic roof');
  });

  it('asks Levels of a one storey plan and gets the layers', () => {
    expect(explodedTags('levels', [{ id: 'L0', name: 'Ground' }])).toHaveLength(4);
  });
});

describe('focusShows and layerLabel', () => {
  it('shows everything without a focus', () => {
    expect(focusShows('levels', null, 'L1', null)).toBe(true);
    expect(focusShows('layers', null, 'L1', 'walls')).toBe(true);
  });

  it('Levels: only the focused storey', () => {
    expect(focusShows('levels', 'L1', 'L1', null)).toBe(true);
    expect(focusShows('levels', 'L1', 'L2', 'walls')).toBe(false);
  });

  it('Layers: only the focused layer, of every storey', () => {
    expect(focusShows('layers', 'walls', 'L0', 'walls')).toBe(true);
    expect(focusShows('layers', 'walls', 'L2', 'walls')).toBe(true);
    expect(focusShows('layers', 'walls', 'L0', 'furniture')).toBe(false);
  });

  it('names the top layer by what the house has', () => {
    expect(layerLabel('roof', true)).toBe('Roof');
    expect(layerLabel('roof', false)).toBe('Ceiling');
    expect(layerLabel('floor', false)).toBe('Floor');
  });
});

describe('focusRange (what the camera frames for a tapped part)', () => {
  const lv = [
    { id: 'L0', elevation: 0 },
    { id: 'L1', elevation: 2.78 },
    { id: 'L2', elevation: 5.56 },
  ];

  it('is null without a focus or for a focus that names nothing', () => {
    expect(focusRange('levels', lv, null, 1, 2.2)).toBeNull();
    expect(focusRange('levels', lv, 'gone', 1, 2.2)).toBeNull();
    expect(focusRange('layers', lv, 'L1', 1, 2.2)).toBeNull();
  });

  it('Levels: the focused storey where it floats', () => {
    const r = focusRange('levels', lv, 'L1', 1, 2.2);

    expect(r?.low).toBeCloseTo(2.78 + LEVEL_GAP);
    expect(r?.high).toBeCloseTo(2.78 + LEVEL_GAP + 2.2);
  });

  it('follows the amount: assembled it is the storey where it stands', () => {
    expect(focusRange('levels', lv, 'L2', 0, 2.2)).toEqual({ low: 5.56, high: 5.56 + 2.2 });
  });

  it('Layers: the layer of every storey, from the lowest to the highest', () => {
    const r = focusRange('layers', lv, 'walls', 1, 2.2);

    expect(r?.low).toBeCloseTo(LAYER_LIFT.walls);
    expect(r?.high).toBeCloseTo(5.56 + 2 * LAYER_LIFT.roof + LAYER_LIFT.walls + 2.2);
  });

  it('a one storey plan frames its layer', () => {
    expect(focusRange('levels', [lv[0]], 'roof', 1, 2.2)).toEqual({
      low: LAYER_LIFT.roof,
      high: LAYER_LIFT.roof + 2.2,
    });
  });
});
