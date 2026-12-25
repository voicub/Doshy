import { describe, expect, it } from 'vitest';
import {
  cleanSkin,
  SKIN_LOOK_IDS,
  MAX_SKIN_MATERIALS,
  normaliseTurn,
  parseSkinRef,
  skinFor,
  skinResourceIds,
  withItemSkins,
  withSkinMaterial,
} from '@/features/models/domain/model-skin.utils';
import { SKIN_LOOKS } from '@/features/models/domain/model-skin-looks.utils';
import { cleanTint, MAX_TINT_KEY } from '@/features/models/domain/model-tint.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

const IMG = `img:skin-${'a'.repeat(24)}`;
const MAT = `mat:mat-${'b'.repeat(24)}`;
const PHOTO = `photo:floor-${'c'.repeat(24)}`;

describe('parseSkinRef', () => {
  it('reads each type apart', () => {
    expect(parseSkinRef(IMG)).toEqual({ type: 'img', id: `skin-${'a'.repeat(24)}` });
    expect(parseSkinRef(MAT)).toEqual({ type: 'mat', id: `mat-${'b'.repeat(24)}` });
    expect(parseSkinRef(PHOTO)).toEqual({ type: 'photo', id: `floor-${'c'.repeat(24)}` });
    expect(parseSkinRef(`look:${SKIN_LOOKS[0].id}`)).toEqual({
      type: 'look',
      id: SKIN_LOOKS[0].id,
    });
  });

  it('refuses a look that is not listed, a bad id, another prefix and non text', () => {
    for (const bad of [
      'look:lava',
      'img:skin-xyz',
      `img:${'a'.repeat(24)}`,
      `mat:skin-${'a'.repeat(24)}`,
      `http:${'a'.repeat(24)}`,
      'img',
      '',
      5,
      null,
    ])
      expect(parseSkinRef(bad)).toBeNull();
  });
});

describe('cleanSkin', () => {
  it('clamps repeat and offset, turns rotation into (-180, 180] and drops defaults', () => {
    const skin = cleanSkin({
      materials: {
        A: { tex: IMG, rep: [1000, 0], off: [5, -5], rot: 450, proj: 'box', keep: true },
        B: { tex: MAT, rep: [1, 1], off: [0, 0], rot: 360, proj: 'uv', keep: false },
      },
    });
    expect(skin?.materials?.A).toEqual({
      tex: IMG,
      rep: [100, 0.02],
      off: [1, -1],
      rot: 90,
      proj: 'box',
      keep: true,
    });
    expect(skin?.materials?.B).toEqual({ tex: MAT });
    expect(normaliseTurn(180)).toBe(180);
    expect(normaliseTurn(-180)).toBe(180);
    expect(normaliseTurn(-0)).toBe(0);
  });

  it('drops bad references, bad keys and an empty result', () => {
    const materials = JSON.parse(
      `{"__proto__":{"tex":"${IMG}"},"ok":{"tex":"${IMG}"},"bad":{"tex":"img:x"},"a\\u0001b":{"tex":"${IMG}"},"":{"tex":"${IMG}"},"${'k'.repeat(MAX_TINT_KEY + 1)}":{"tex":"${IMG}"}}`,
    );
    expect(Object.keys(cleanSkin({ materials })?.materials ?? {})).toEqual(['ok']);
    expect(cleanSkin({ materials: { bad: { tex: 'x' } } })).toBeUndefined();
    expect(cleanSkin({})).toBeUndefined();
    expect(cleanSkin(null)).toBeUndefined();
  });

  it('keeps at most 32 materials', () => {
    const materials = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [`m${i}`, { tex: IMG }]),
    );
    expect(Object.keys(cleanSkin({ materials })?.materials ?? {})).toHaveLength(MAX_SKIN_MATERIALS);
  });

  it('accepts the same keys as the colour tint', () => {
    const keys = [
      'Fabric',
      'a b',
      'k'.repeat(MAX_TINT_KEY),
      'k'.repeat(MAX_TINT_KEY + 1),
      '',
      'x\u0007',
    ];
    const tint = cleanTint({ materials: Object.fromEntries(keys.map((k) => [k, '#aabbcc'])) });
    const skin = cleanSkin({ materials: Object.fromEntries(keys.map((k) => [k, { tex: IMG }])) });
    expect(Object.keys(skin?.materials ?? {})).toEqual(Object.keys(tint?.materials ?? {}));
  });
});

describe('withSkinMaterial and skinFor', () => {
  it('sets and clears one material, and gives undefined when nothing is left', () => {
    const one = withSkinMaterial(undefined, 'A', { tex: IMG });
    expect(skinFor(one, 'A')).toEqual({ tex: IMG });
    expect(skinFor(one, 'toString')).toBeUndefined();
    const two = withSkinMaterial(one, 'B', { tex: MAT });
    expect(Object.keys(two?.materials ?? {})).toEqual(['A', 'B']);
    expect(withSkinMaterial(two, 'A', null)?.materials).toEqual({ B: { tex: MAT } });
    expect(withSkinMaterial(one, 'A', null)).toBeUndefined();
  });
});

describe('skinResourceIds', () => {
  it('lists each stored resource once and none for a procedural look', () => {
    const skin = (...tex: string[]) => ({
      materials: Object.fromEntries(tex.map((t, i) => [`m${i}`, { tex: t }])),
    });
    const ids = skinResourceIds([
      { skin: skin(IMG, MAT, 'look:wood') },
      { skin: skin(IMG, PHOTO) },
      {},
    ]);
    expect(ids.sort()).toEqual(
      [`skin-${'a'.repeat(24)}`, `mat-${'b'.repeat(24)}`, `floor-${'c'.repeat(24)}`].sort(),
    );
  });
});

describe('withItemSkins', () => {
  it('returns the same plan when every skin is clean or absent', () => {
    const clean = makePlan({
      items: [
        makeItem({ id: 'a', skin: { materials: { M: { tex: IMG } } } }),
        makeItem({ id: 'b' }),
      ],
    });
    expect(withItemSkins(clean)).toBe(clean);
    const none = makePlan({ items: [makeItem({ id: 'b' })] });
    expect(withItemSkins(none)).toBe(none);
  });

  it('repairs a damaged skin and removes a hopeless one', () => {
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', skin: { materials: { M: { tex: IMG, rot: 270 }, N: { tex: 'x' } } } }),
        makeItem({ id: 'b', skin: { materials: { N: { tex: 'x' } } } }),
      ],
    });
    const next = withItemSkins(plan);
    expect(next).not.toBe(plan);
    expect(next.items[0].skin).toEqual({ materials: { M: { tex: IMG, rot: -90 } } });
    expect('skin' in next.items[1]).toBe(false);
  });
});

describe('SKIN_LOOK_IDS', () => {
  it('lists exactly the looks that have a table entry, so a reference never names a look nobody can draw', () => {
    expect([...SKIN_LOOK_IDS]).toEqual(SKIN_LOOKS.map((l) => l.id));
  });
});
