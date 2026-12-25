import { describe, expect, it } from 'vitest';
import { SKIN_REP, cleanSkinMaterial } from '@/features/models/domain/model-skin.utils';
import { SKIN_LOOKS, lookOf } from '@/features/models/domain/model-skin-looks.utils';
import {
  REP_SLIDER,
  freshSkin,
  repText,
  repToSlider,
  sliderToRep,
  startRep,
  tileMetres,
  withProjection,
  withRep,
} from '@/features/models/domain/skin-controls.utils';

const MAT = `mat:mat-${'a'.repeat(24)}`;
const IMG = `img:skin-${'b'.repeat(24)}`;

describe('freshSkin', () => {
  it('maps through the model UVs with the default repeat when they are fine', () => {
    expect(cleanSkinMaterial(freshSkin(IMG, 'ok'))).toEqual({ tex: IMG });
  });

  it('chooses box mapping when the UVs are missing or degenerate', () => {
    for (const uv of ['missing', 'degenerate'] as const)
      expect(cleanSkinMaterial(freshSkin(IMG, uv))).toEqual({ tex: IMG, proj: 'box' });
  });

  it('starts a look in box mode at one tile per its real size', () => {
    const wood = lookOf('wood');
    const skin = freshSkin('look:wood', 'missing');
    expect(skin.rep?.[0]).toBeCloseTo(1 / (wood?.tileM ?? 1), 2);
    expect(skin.proj).toBe('box');
  });

  it('starts a Poly Haven texture in box mode at its header size', () => {
    expect(freshSkin(MAT, 'degenerate', 0.5).rep).toEqual([2, 2]);
  });

  it('keeps a look at one picture across in uv mode', () => {
    expect(freshSkin('look:brick', 'ok').rep).toEqual([1, 1]);
  });
});

describe('tileMetres and startRep', () => {
  it('uses the look tile, the header size, else one metre', () => {
    expect(tileMetres('look:wood')).toBe(lookOf('wood')?.tileM);
    expect(tileMetres(MAT, 0.25)).toBe(0.25);
    expect(tileMetres(MAT)).toBe(1);
    expect(tileMetres(IMG, 3)).toBe(1);
    expect(tileMetres('look:nope')).toBe(1);
  });

  it('stays inside the allowed repeat', () => {
    for (const l of SKIN_LOOKS) {
      const [r] = startRep(`look:${l.id}`, 'box');
      expect(r).toBeGreaterThanOrEqual(SKIN_REP.min);
      expect(r).toBeLessThanOrEqual(SKIN_REP.max);
    }
    expect(startRep(MAT, 'box', 0.0001)[0]).toBe(SKIN_REP.max);
  });
});

describe('withProjection', () => {
  it('swaps the repeat for the new mapping and drops or sets proj', () => {
    const uv = { tex: IMG, rep: [4, 4] as [number, number], rot: 90 as const };
    const box = withProjection(uv, 'box');
    expect(box).toMatchObject({ tex: IMG, proj: 'box', rot: 90, rep: [1, 1] });
    const back = withProjection(box, 'uv');
    expect(back.proj).toBeUndefined();
    expect(back.rot).toBe(90);
  });
});

describe('repeat slider', () => {
  it('round trips in both modes and covers the whole allowed range', () => {
    for (const proj of ['uv', 'box'] as const)
      for (const rep of [SKIN_REP.min, 0.5, 1, 7.5, SKIN_REP.max])
        expect(sliderToRep(repToSlider(rep, proj), proj)).toBeCloseTo(rep, 1);
    expect(repToSlider(SKIN_REP.min, 'uv')).toBeCloseTo(REP_SLIDER.min);
    expect(repToSlider(SKIN_REP.max, 'uv')).toBeCloseTo(REP_SLIDER.max);
  });

  it('is a size in box mode: dragging right makes the picture bigger', () => {
    expect(repToSlider(0.5, 'box')).toBeGreaterThan(repToSlider(2, 'box'));
    expect(repToSlider(0.5, 'uv')).toBeLessThan(repToSlider(2, 'uv'));
  });

  it('clamps positions outside the slider', () => {
    expect(sliderToRep(99, 'uv')).toBe(SKIN_REP.max);
    expect(sliderToRep(-99, 'uv')).toBe(SKIN_REP.min);
  });
});

describe('repText', () => {
  it('reads pictures across in uv mode and a size in box mode', () => {
    expect(repText(2.5, 'uv')).toBe('2.5 across');
    expect(repText(2.5, 'box')).toBe('40 cm');
    expect(repText(0.5, 'box')).toBe('2 m');
    expect(repText(1, 'box')).toBe('1 m');
  });
});

describe('withRep', () => {
  const m = { tex: IMG, rep: [2, 3] as [number, number] };

  it('sets one axis when not linked', () => {
    expect(withRep(m, 0, 5, false).rep).toEqual([5, 3]);
    expect(withRep(m, 1, 5, false).rep).toEqual([2, 5]);
  });

  it('sets both axes when linked', () => {
    expect(withRep(m, 1, 5, true).rep).toEqual([5, 5]);
  });

  it('clamps to the allowed repeat', () => {
    expect(withRep(m, 0, 1e6, true).rep).toEqual([SKIN_REP.max, SKIN_REP.max]);
  });
});
