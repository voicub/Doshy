import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  MIRROR_ROUGH,
  hintOf,
  lookKey,
  resolveLook,
  type PbrLevel,
} from '@/features/polyhaven/domain/material-presets.utils';
import { MAT_CLASSES } from '@/features/polyhaven/domain/materials-pbr.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';

const at = (pbr: PbrLevel, textures: 0 | 1 | 2 = pbr === 'basic' ? 0 : 1) => ({ pbr, textures });

describe('hintOf', () => {
  it('knows varnished furniture from decoration and plain props', () => {
    assert.equal(hintOf('Standing desk', 'Office').furniture, true);
    assert.equal(hintOf('Coffee table', 'Living').furniture, true);
    assert.equal(hintOf('Patio table', 'Outdoor').furniture, false);
    assert.equal(hintOf('Candle', 'Decor').furniture, false);
  });
  it('gives soft and outdoor categories their own roughness and fuzz', () => {
    assert.equal(hintOf('Dog', 'Animals').rough, 0.92);
    assert.ok((hintOf('Dog', 'Animals').fuzz ?? 0) > 0);
    assert.equal(hintOf('Sofa', 'Living').rough, undefined);
    assert.equal(hintOf('Velvet armchair', 'Living').nap, true);
  });
});

describe('resolveLook per tier', () => {
  const lacquer = { c: '#f2f1ee', tex: 'paint', rough: 0.3 } as const;
  const steel = { c: '#b8bcc2', tex: 'metal', metal: 1, rough: 0.38 } as const;
  const wood = { c: '#c9a26b', tex: 'wood', rough: 0.55 } as const;

  it('basic keeps the flat look: authored roughness, no metal, no layers', () => {
    const l = resolveLook(steel, at('basic'));
    assert.equal(l.metal, 0);
    assert.equal(l.rough, 0.38);
    assert.equal(l.clearcoat, 0);
    assert.equal(l.sheen, 0);
    assert.equal(resolveLook({ c: '#fff', tex: 'wood' }, at('basic')).rough, 0.8);
  });
  it('standard adds metalness and the class roughness, still no layers', () => {
    assert.equal(resolveLook(steel, at('standard')).metal, 1);
    assert.equal(
      resolveLook({ c: '#fff', tex: 'metal' }, at('standard')).metal,
      MAT_CLASSES.metal.metal,
    );
    assert.equal(
      resolveLook({ c: '#fff', tex: 'wood' }, at('standard')).rough,
      MAT_CLASSES.wood.rough,
    );
    const l = resolveLook(lacquer, at('standard'));
    assert.equal(l.clearcoat, 0);
    assert.equal(l.rough, 0.3);
  });
  it('full coats lacquer and keeps the layer under it softer than the surface was authored', () => {
    const l = resolveLook(lacquer, at('full', 2));
    assert.ok(l.clearcoat > 0.9);
    assert.ok(l.rough > 0.3 && l.rough <= 0.5);
    assert.ok(l.coatRough < 0.3 && l.coatRough >= 0.04);
  });
  it('full leaves matt paint, metal and plain wood uncoated, and varnishes furniture wood', () => {
    assert.equal(resolveLook({ c: '#fff', tex: 'paint', rough: 0.85 }, at('full')).clearcoat, 0);
    assert.equal(resolveLook(steel, at('full')).clearcoat, 0);
    assert.equal(resolveLook(wood, at('full')).clearcoat, 0);
    const desk = resolveLook(wood, { ...at('full'), hint: hintOf('Desk', 'Office') });
    assert.ok(desk.clearcoat > 0.1 && desk.clearcoat <= 0.3);
    assert.equal(
      resolveLook(wood, { ...at('full'), hint: hintOf('Patio table', 'Outdoor') }).clearcoat,
      0,
    );
  });
  it('full gives fabric its sheen, plush more, fur some', () => {
    const fab = { c: '#888', tex: 'fabric', rough: 0.95 } as const;
    assert.equal(resolveLook(fab, at('full')).sheen, MAT_CLASSES.fabric.sheen);
    assert.equal(
      resolveLook(fab, { ...at('full'), hint: hintOf('Velvet sofa', 'Living') }).sheen,
      0.9,
    );
    assert.ok(
      resolveLook({ c: '#8a6a4a', rough: 0.9 }, { ...at('full'), hint: hintOf('Dog', 'Animals') })
        .sheen > 0,
    );
    assert.equal(resolveLook(fab, at('standard')).sheen, 0);
  });
  it('ceramic is always glazed at full, as it was', () => {
    const l = resolveLook({ c: '#fff', tex: 'ceramic', rough: 0.18 }, at('full'));
    assert.equal(l.clearcoat, MAT_CLASSES.ceramic.clearcoat);
  });
  it('an explicit Part.coat wins and the surface is left as authored', () => {
    const l = resolveLook({ c: '#fff', tex: 'paint', rough: 0.9, coat: 0.7 }, at('full'));
    assert.equal(l.clearcoat, 0.7);
    assert.equal(l.rough, 0.9);
    assert.equal(
      resolveLook({ c: '#fff', tex: 'paint', rough: 0.9, coat: 0.7 }, at('standard')).clearcoat,
      0,
    );
  });
  it('an animal or garden piece with no roughness of its own is not plastic', () => {
    for (const [label, cat] of [
      ['Dog', 'Animals'],
      ['Shed', 'Garden'],
    ] as const) {
      const l = resolveLook({ c: '#8a6a4a' }, { ...at('standard'), hint: hintOf(label, cat) });
      assert.ok(l.rough >= 0.75, cat);
    }
  });
});

describe('the owner surface sliders', () => {
  const p = { c: '#b8bcc2', tex: 'metal', metal: 1, rough: 0.38 } as const;
  it('replace the part values at every tier, Eco keeping metal at or under 0.6', () => {
    assert.equal(
      resolveLook(p, { ...at('standard'), surface: { rough: 0.2, metal: 0.5 } }).rough,
      0.2,
    );
    assert.equal(resolveLook(p, { ...at('standard'), surface: { metal: 0.5 } }).metal, 0.5);
    assert.equal(resolveLook(p, { ...at('basic'), surface: { metal: 1 } }).metal, 0.6);
    assert.equal(resolveLook(p, { ...at('basic'), surface: { rough: 0.1 } }).rough, 0.1);
  });
  it('sweeping glossiness fades the coat in without a jump', () => {
    const paint = { c: '#fff', tex: 'paint' } as const;
    let prev = -1;
    for (let r = 0.7; r >= 0.05; r -= 0.01) {
      const c = resolveLook(paint, { ...at('full'), surface: { rough: r } }).clearcoat;
      if (prev >= 0) assert.ok(Math.abs(c - prev) <= 0.1, `step at ${r.toFixed(2)}`);
      prev = c;
    }
  });
});

describe('lookKey and the whole catalog', () => {
  it('is the same for looks that only differ below the 0.05 steps', () => {
    const a = resolveLook({ c: '#fff', tex: 'wood', rough: 0.51 }, at('standard'));
    const b = resolveLook({ c: '#fff', tex: 'wood', rough: 0.52 }, at('standard'));
    assert.equal(lookKey(a), lookKey(b));
    assert.notEqual(
      lookKey(a),
      lookKey(resolveLook({ c: '#fff', tex: 'wood', rough: 0.7 }, at('standard'))),
    );
  });
  it('keeps every part of every kind inside physical bounds at every tier and bounds the material count', () => {
    const keys: Record<PbrLevel, Set<string>> = {
      basic: new Set(),
      standard: new Set(),
      full: new Set(),
    };
    for (const d of Object.values(CATALOG)) {
      const hint = hintOf(d.label, d.cat);
      for (const p of d.parts) {
        for (const pbr of ['basic', 'standard', 'full'] as const) {
          const l = resolveLook(p, {
            ...at(pbr, pbr === 'full' ? 2 : pbr === 'standard' ? 1 : 0),
            hint,
          });
          for (const v of [l.rough, l.metal, l.sheen, l.clearcoat, l.coatRough])
            assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${d.label} ${pbr}`);
          if (l.textured) assert.ok(l.rough >= 0 && MIRROR_ROUGH > 0);
          keys[pbr].add(`${lookKey(l)}|${p.c}`);
        }
      }
    }
    // a bounded vocabulary: the catalog is 34 000 parts, the distinct looks stay in the low thousands (each colour is one more material, as before)
    assert.ok(keys.full.size < 9000, `full looks ${keys.full.size}`);
    assert.ok(
      keys.full.size < keys.basic.size * 2.2,
      `full ${keys.full.size} vs basic ${keys.basic.size}`,
    );
  });
});
