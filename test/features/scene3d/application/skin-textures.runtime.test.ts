import { describe, expect, it } from 'vitest';
import { DataTexture } from 'three';
import { parseSkinRef, type SkinRef } from '@/features/models/domain/model-skin.utils';
import {
  createSkinRegistry,
  skinKey,
  skinPlan,
  skinSize,
  type SkinLoaded,
  type SkinLoader,
  type SkinPlan,
} from '@/features/scene3d/application/skin-textures.runtime';

const ref = (tex: string): SkinRef => {
  const r = parseSkinRef(tex);
  if (!r) throw new Error(`bad ref ${tex}`);
  return r;
};
const IMG = ref('img:skin-0123456789abcdef01234567');
const MAT = ref('mat:mat-0123456789abcdef01234567');
const LOOK = ref('look:wood');
const PLAN: SkinPlan = { px: 2048, look: 512, rough: true, normal: false };

/** A loader the test finishes by hand: `finish(n)` completes the n-th request. */
function fakeLoader() {
  const calls: {
    ref: SkinRef;
    plan: SkinPlan;
    signal: AbortSignal;
    done: (l: SkinLoaded | null) => void;
  }[] = [];
  const freed: number[] = [];
  const load: SkinLoader = (r, plan, signal) =>
    new Promise((resolve) => calls.push({ ref: r, plan, signal, done: resolve }));
  const loaded = (n: number): SkinLoaded => ({
    map: new DataTexture(new Uint8Array(4), 1, 1),
    free: () => freed.push(n),
  });
  return { load, calls, freed, loaded };
}
/** Lets the registry's promise chains settle (microtasks only, no clock). */
const tick = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

describe('skin texture sizes per tier', () => {
  it('caps uploads at what a model picture may be and library pictures at 1024', () => {
    expect(skinSize(IMG, { ...PLAN, px: 512 })).toBe(512);
    expect(skinSize(IMG, { ...PLAN, px: 4096 })).toBe(2048);
    expect(skinSize(MAT, { ...PLAN, px: 512 })).toBe(512);
    expect(skinSize(MAT, { ...PLAN, px: 4096 })).toBe(1024);
    expect(skinSize(LOOK, PLAN)).toBe(512);
  });

  it('follows the tier: colour only at Eco and Light, roughness at Balanced, normal at Detailed and Ultra', () => {
    expect(skinPlan('eco')).toEqual({ px: 512, look: 256, rough: false, normal: false });
    expect(skinPlan('low')).toEqual({ px: 1024, look: 256, rough: false, normal: false });
    expect(skinPlan('medium')).toEqual({ px: 2048, look: 256, rough: true, normal: false });
    expect(skinPlan('high')).toEqual({ px: 2048, look: 512, rough: true, normal: true });
    expect(skinPlan('ultra')).toEqual({ px: 4096, look: 1024, rough: true, normal: true });
  });

  it('keys by reference and size; a material also by the pictures the tier adds', () => {
    expect(skinKey(IMG, { ...PLAN, normal: true })).toBe(skinKey(IMG, PLAN)); // only materials have more pictures
    expect(skinKey(IMG, PLAN)).not.toBe(skinKey(IMG, { ...PLAN, px: 1024 }));
    expect(skinKey(MAT, PLAN)).not.toBe(skinKey(MAT, { ...PLAN, normal: true }));
    expect(skinKey(MAT, { ...PLAN, px: 4096 })).toBe(skinKey(MAT, { ...PLAN, px: 2048 })); // both 1024 px
  });
});

describe('skin texture registry', () => {
  it('loads once for many copies and calls each back, at once for a latecomer', async () => {
    const f = fakeLoader();
    const acquire = createSkinRegistry(f.load, (free) => free());
    const got: number[] = [];
    acquire(IMG, PLAN, () => got.push(1));
    acquire(IMG, PLAN, () => got.push(2));
    expect(f.calls).toHaveLength(1);
    f.calls[0].done(f.loaded(1));
    await tick();
    expect(got).toEqual([1, 2]);
    acquire(IMG, PLAN, () => got.push(3));
    expect(got).toEqual([1, 2, 3]);
    expect(f.calls).toHaveLength(1);
  });

  it('frees on the last release only, and loads again afterwards', async () => {
    const f = fakeLoader();
    const acquire = createSkinRegistry(f.load, (free) => free());
    const [a, b] = [acquire(IMG, PLAN, () => {}), acquire(IMG, PLAN, () => {})];
    f.calls[0].done(f.loaded(1));
    await tick();
    a();
    a(); // a second release of the same hold counts nothing
    expect(f.freed).toEqual([]);
    b();
    expect(f.freed).toEqual([1]);
    acquire(IMG, PLAN, () => {});
    expect(f.calls).toHaveLength(2);
  });

  it('keeps a set per size: another tier size is another load, and the old one is freed when its copies leave', async () => {
    const f = fakeLoader();
    const acquire = createSkinRegistry(f.load, (free) => free());
    const old = acquire(IMG, { ...PLAN, px: 1024 }, () => {});
    f.calls[0].done(f.loaded(1));
    await tick();
    const next = acquire(IMG, PLAN, () => {});
    f.calls[1].done(f.loaded(2));
    await tick();
    old();
    expect(f.freed).toEqual([1]);
    next();
    expect(f.freed).toEqual([1, 2]);
  });

  it('aborts a load nobody waits for any more and frees what it made if it still finishes', async () => {
    const f = fakeLoader();
    const acquire = createSkinRegistry(f.load, (free) => free());
    const got: number[] = [];
    acquire(IMG, PLAN, () => got.push(1))();
    expect(f.calls[0].signal.aborted).toBe(true);
    f.calls[0].done(f.loaded(1));
    await tick();
    expect(got).toEqual([]);
    expect(f.freed).toEqual([1]);
  });

  it('never calls back for a picture that cannot be loaded, warns once, and the next copy tries again', async () => {
    const f = fakeLoader();
    const warnings: string[] = [];
    const acquire = createSkinRegistry(
      f.load,
      (free) => free(),
      (m) => warnings.push(m),
    );
    let called = false;
    acquire(IMG, PLAN, () => (called = true));
    f.calls[0].done(null);
    await tick();
    expect(called).toBe(false);
    expect(warnings).toHaveLength(1);
    acquire(IMG, PLAN, () => {});
    expect(f.calls).toHaveLength(2);
  });

  it('treats a loader that throws like a missing picture', async () => {
    const warnings: string[] = [];
    const acquire = createSkinRegistry(
      () => Promise.reject(new Error('decode')),
      (free) => free(),
      (m) => warnings.push(m),
    );
    let called = false;
    acquire(IMG, PLAN, () => (called = true));
    await tick();
    expect(called).toBe(false);
    expect(warnings).toHaveLength(1);
  });

  it('does not call back after a copy released before the picture arrived', async () => {
    const f = fakeLoader();
    const acquire = createSkinRegistry(f.load, (free) => free());
    const got: number[] = [];
    const first = acquire(IMG, PLAN, () => got.push(1));
    acquire(IMG, PLAN, () => got.push(2));
    first();
    f.calls[0].done(f.loaded(1));
    await tick();
    expect(got).toEqual([2]);
  });

  it('tells a hold that asked to know when the picture cannot be loaded, and not one that got it', async () => {
    const f = fakeLoader();
    const acquire = createSkinRegistry(
      f.load,
      (free) => free(),
      () => {},
    );
    const failed: string[] = [];
    acquire(
      IMG,
      PLAN,
      () => {},
      () => failed.push('a'),
    );
    acquire(
      IMG,
      PLAN,
      () => {},
      () => failed.push('b'),
    )();
    f.calls[0].done(null);
    await tick();
    expect(failed).toEqual(['a']); // the one that released first is not told

    const ok: string[] = [];
    acquire(
      LOOK,
      PLAN,
      () => {},
      () => ok.push('failed'),
    );
    f.calls[1].done(f.loaded(1));
    await tick();
    expect(ok).toEqual([]);
  });
});
