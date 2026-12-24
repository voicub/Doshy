import { describe, expect, it } from 'vitest';
import {
  cleanHex,
  cleanTint,
  MAX_TINT_KEY,
  MAX_TINT_MATERIALS,
  tintFor,
  withItemTints,
  withTintAll,
  withTintMaterial,
} from '@/features/models/domain/model-tint.utils';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

describe('cleanHex', () => {
  it('takes #rrggbb and #rgb in any case and gives lower case #rrggbb', () => {
    expect(cleanHex('#A1B2C3')).toBe('#a1b2c3');
    expect(cleanHex(' #f0a ')).toBe('#ff00aa');
  });

  it('refuses everything that is not a hex colour, including css that could carry more', () => {
    for (const bad of ['red', 'a1b2c3', '#a1b2c', '#a1b2c3d', 'rgb(1,2,3)', 'url(x)', '', 5, null])
      expect(cleanHex(bad)).toBeUndefined();
  });
});

describe('cleanTint', () => {
  it('keeps a valid tint and normalises its colours', () => {
    expect(cleanTint({ all: '#ABCDEF', materials: { Wood: '#123', Metal: '#000000' } })).toEqual({
      all: '#abcdef',
      materials: { Wood: '#112233', Metal: '#000000' },
    });
  });

  it('drops bad colours, empty, long and dangerous keys, and an empty result is undefined', () => {
    expect(cleanTint({ all: 'green', materials: { '': '#ffffff', x: 'nope' } })).toBeUndefined();
    const bad = JSON.parse(
      '{"materials":{"__proto__":"#ffffff","ok":"#ffffff","a\\nb":"#000000"}}',
    );
    const long = { materials: { ['k'.repeat(MAX_TINT_KEY + 1)]: '#ffffff' } };
    expect(cleanTint(bad)).toEqual({ materials: { ok: '#ffffff' } });
    expect(cleanTint(long)).toBeUndefined();
  });

  it('keeps at most 32 materials', () => {
    const materials = Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`m${i}`, '#ffffff']),
    );
    expect(Object.keys(cleanTint({ materials })?.materials ?? {})).toHaveLength(MAX_TINT_MATERIALS);
  });

  it('is undefined for anything that is not an object', () => {
    for (const v of [undefined, null, 'x', 3, [], ['#ffffff']])
      expect(cleanTint(v)).toBeUndefined();
  });
});

describe('tintFor', () => {
  const tint = { all: '#111111', materials: { Fabric: '#222222' } };

  it('prefers the colour of the material over the whole-model colour', () => {
    expect(tintFor(tint, 'Fabric')).toBe('#222222');
    expect(tintFor(tint, 'Legs')).toBe('#111111');
  });

  it('is undefined with no tint, no match or a key like "constructor"', () => {
    expect(tintFor(undefined, 'Fabric')).toBeUndefined();
    expect(tintFor({ materials: { Fabric: '#222222' } }, 'Legs')).toBeUndefined();
    expect(tintFor({ materials: {} }, 'constructor')).toBeUndefined();
  });
});

describe('withTintAll and withTintMaterial', () => {
  it('set and clear a colour without touching the other one', () => {
    const a = withTintAll(undefined, '#112233');
    const b = withTintMaterial(a, 'Wood', '#445566');
    expect(b).toEqual({ all: '#112233', materials: { Wood: '#445566' } });
    expect(withTintAll(b, null)).toEqual({ materials: { Wood: '#445566' } });
    expect(withTintMaterial(b, 'Wood', null)).toEqual({ all: '#112233' });
  });

  it('give undefined when the last colour goes, so the field leaves the plan', () => {
    expect(withTintAll({ all: '#112233' }, null)).toBeUndefined();
    expect(withTintMaterial({ materials: { Wood: '#445566' } }, 'Wood', null)).toBeUndefined();
  });

  it('do not change the tint they were given', () => {
    const tint = { all: '#112233', materials: { Wood: '#445566' } };
    const before = JSON.stringify(tint);
    withTintMaterial(tint, 'Wood', '#000000');
    withTintAll(tint, null);
    expect(JSON.stringify(tint)).toBe(before);
  });
});

describe('withItemTints', () => {
  it('is the same plan when every tint is valid or there is none', () => {
    const plain = makePlan({ items: [makeItem({ id: 'a' })] });
    const good = makePlan({ items: [makeItem({ id: 'a', tint: { all: '#aabbcc' } })] });
    expect(withItemTints(plain)).toBe(plain);
    expect(withItemTints(good)).toBe(good);
  });

  it('repairs a damaged tint and removes one with nothing left, leaving other items alone', () => {
    const other = makeItem({ id: 'z' });
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', tint: { all: '#ABC', materials: { x: 'bad' } } }),
        makeItem({ id: 'b', tint: { all: 'bad' } }),
        other,
      ],
    });

    const out = withItemTints(plan);

    expect(out.items[0].tint).toEqual({ all: '#aabbcc' });
    expect('tint' in out.items[1]).toBe(false);
    expect(out.items[2]).toBe(other);
  });
});
