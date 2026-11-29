import { describe, expect, it } from 'vitest';
import { blendLook, makeLook } from '@/features/scene3d/domain/look.utils';

describe('blendLook', () => {
  it('is the night stop at 0, the dusk stop at 0.5 and the day stop at 1', () => {
    const look = makeLook();
    blendLook(0, look);
    expect([look.hemiI, look.sunI, look.fillI, look.env, look.bloom]).toEqual([
      0.4, 0.6, 0.15, 0.2, 0.95,
    ]);
    blendLook(0.5, look);
    expect([look.hemiI, look.sunI, look.fillI, look.env, look.bloom]).toEqual([
      1.1, 1.9, 0.5, 0.45, 0.7,
    ]);
    blendLook(1, look);
    expect([look.hemiI, look.sunI, look.fillI, look.env, look.bloom]).toEqual([
      0.8, 3.0, 0.25, 0.5, 0.3,
    ]);
  });

  it('blends halfway between two stops', () => {
    const look = makeLook();
    blendLook(0.25, look); // halfway night -> dusk
    expect(look.sunI).toBeCloseTo(1.25, 9);
    expect(look.shaft).toBeCloseTo(0.425, 9);
    expect(look.saturation).toBeCloseTo(0.975, 9);
    expect(look.contrast).toBeCloseTo(0.29, 9);
    blendLook(0.75, look); // halfway dusk -> day
    expect(look.sunI).toBeCloseTo(2.45, 9);
  });

  it('blends the colours and the grade triples too', () => {
    const look = makeLook();
    blendLook(1, look);
    expect(look.sunC.getHexString()).toBe('fff2e0');
    expect(look.highlightTint).toEqual([1.03, 1, 0.95]);
    blendLook(0, look);
    expect(look.sunC.getHexString()).toBe('8ea3d8');
    expect(look.shadowLift).toEqual([0, 0.012, 0.028]);
  });

  it('rewrites the look it is given in place and returns it (the frame loop allocates nothing)', () => {
    const look = makeLook();
    const tint = look.highlightTint;
    const sky = look.hemiSky;
    expect(blendLook(0.3, look)).toBe(look);
    expect(look.highlightTint).toBe(tint);
    expect(look.hemiSky).toBe(sky);
  });
});
