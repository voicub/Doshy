import { describe, expect, it } from 'vitest';
import {
  LOD_HYSTERESIS,
  glassRefracts,
  TIER_LOD,
  lodLevel,
  pixelsPerMetre,
  sphereDiameterPx,
  trianglesAt,
  type LodPolicy,
} from '@/features/scene3d/domain/screen-lod.utils';

const policy: LodPolicy = { cullPx: 3, farPx: 90, glassPx: 240 };

describe('pixelsPerMetre', () => {
  it('is the zoom of an orthographic camera at any distance', () => {
    expect(pixelsPerMetre({ ortho: true, zoom: 48 }, 5)).toBe(48);
    expect(pixelsPerMetre({ ortho: true, zoom: 48 }, 50)).toBe(48);
  });

  it('falls with distance for a perspective camera', () => {
    const cam = { ortho: false as const, fovDeg: 60, viewportH: 768 };
    const near = pixelsPerMetre(cam, 2);
    expect(pixelsPerMetre(cam, 4)).toBeCloseTo(near / 2, 6);
    // at 2 m a 60 degree lens sees 2.31 m of height: 768 / 2.31 pixels per metre
    expect(near).toBeCloseTo(768 / (2 * 2 * Math.tan(Math.PI / 6)), 6);
  });

  it('never divides by zero at the camera', () => {
    expect(Number.isFinite(pixelsPerMetre({ ortho: false, fovDeg: 50, viewportH: 700 }, 0))).toBe(
      true,
    );
  });
});

describe('lodLevel', () => {
  it('culls a speck, draws far when small and near when big', () => {
    expect(lodLevel(2, 'near', policy, true)).toBe('cull');
    expect(lodLevel(40, 'near', policy, true)).toBe('far');
    expect(lodLevel(200, 'near', policy, true)).toBe('near');
  });

  it('keeps near for a file with no far level, still culls specks', () => {
    expect(lodLevel(40, 'near', policy, false)).toBe('near');
    expect(lodLevel(1, 'near', policy, false)).toBe('cull');
  });

  it('goes back to a finer level only with a margin (hysteresis)', () => {
    const grow = 1 + LOD_HYSTERESIS;
    // just under the switch size: far; just over it while far: still far until the margin
    expect(lodLevel(89, 'near', policy, true)).toBe('far');
    expect(lodLevel(91, 'far', policy, true)).toBe('far');
    expect(lodLevel(90 * grow - 1, 'far', policy, true)).toBe('far');
    expect(lodLevel(90 * grow + 1, 'far', policy, true)).toBe('near');
    // and near stays near right at the border
    expect(lodLevel(90, 'near', policy, true)).toBe('near');
    // a culled speck needs the margin too
    expect(lodLevel(3.2, 'cull', policy, true)).toBe('cull');
    expect(lodLevel(3 * grow + 0.1, 'cull', policy, true)).toBe('far');
  });

  it('never flips a piece that jitters around a border', () => {
    let level = lodLevel(100, 'near', policy, true);
    let flips = 0;
    for (const px of [88, 92, 86, 95, 89, 99, 87, 105, 91]) {
      const next = lodLevel(px, level, policy, true);
      if (next !== level) flips++;
      level = next;
    }
    expect(flips).toBeLessThanOrEqual(1);
  });

  it('Eco and Light always draw the far level of a file that has one', () => {
    expect(lodLevel(5000, 'near', TIER_LOD.eco, true)).toBe('far');
    expect(lodLevel(5000, 'near', TIER_LOD.low, true)).toBe('far');
    expect(lodLevel(5000, 'near', TIER_LOD.eco, false)).toBe('near');
    expect(lodLevel(3, 'near', TIER_LOD.eco, true)).toBe('cull');
  });

  it('gets stricter about detail as the tier rises', () => {
    expect(TIER_LOD.medium.farPx).toBeGreaterThan(TIER_LOD.high.farPx);
    expect(TIER_LOD.high.farPx).toBeGreaterThan(TIER_LOD.ultra.farPx);
  });
});

describe('glassRefracts', () => {
  it('refracts only when the model is big, with a margin to come back', () => {
    expect(glassRefracts(100, false, policy)).toBe(false);
    expect(glassRefracts(250, false, policy)).toBe(false); // plain glass needs the size plus the margin
    expect(glassRefracts(240 * (1 + LOD_HYSTERESIS), false, policy)).toBe(true);
    expect(glassRefracts(240, true, policy)).toBe(true);
    expect(glassRefracts(239, true, policy)).toBe(false);
  });

  it('never refracts on the tiers that cannot pay for it', () => {
    expect(glassRefracts(5000, false, TIER_LOD.medium)).toBe(false);
    expect(glassRefracts(5000, true, TIER_LOD.eco)).toBe(false);
    expect(TIER_LOD.high.glassPx).toBeGreaterThan(TIER_LOD.ultra.glassPx);
  });
});

describe('sphereDiameterPx and trianglesAt', () => {
  it('measures a 1 m sphere on a 48 px per metre view as 96 px across of its radius', () => {
    expect(sphereDiameterPx(0.5, 48)).toBe(48);
  });

  it('counts the triangles of a level', () => {
    expect(trianglesAt('near', 18_000, 3000)).toBe(18_000);
    expect(trianglesAt('far', 18_000, 3000)).toBe(3000);
    expect(trianglesAt('far', 18_000, null)).toBe(18_000);
    expect(trianglesAt('cull', 18_000, 3000)).toBe(0);
  });
});
