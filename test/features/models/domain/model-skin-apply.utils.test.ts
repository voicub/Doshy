import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  DataTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshNormalMaterial,
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { instanceOf } from '@/features/models/domain/model-load.utils';
import type { SkinTextures } from '@/features/models/domain/model-skin-apply.utils';
import { BOX_UV_KEY } from '@/features/models/domain/model-skin-uv.utils';
import type { ItemSkin, SkinMaterial } from '@/features/models/domain/model-skin.utils';
import { createTinter, materialKeys } from '@/features/models/domain/model-tint-apply.utils';

const IMG = 'img:skin-0123456789abcdef01234567';
const MAT = 'mat:mat-0123456789abcdef01234567';
const box = new BoxGeometry(1, 1, 1);

const picture = (grey = 255): Texture => {
  const t = new DataTexture(new Uint8Array([grey, grey, grey, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

/** A cabinet the way the optimiser leaves it: a "near" group, one mesh per material. Wood has the old picture, normal and roughness (roughness and metalness are one texture, the glTF way). */
function cabinet() {
  const [oldMap, oldNormal, oldRough] = [picture(10), picture(20), picture(30)];
  const wood = new MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 1 });
  wood.name = 'Wood';
  Object.assign(wood, {
    map: oldMap,
    normalMap: oldNormal,
    roughnessMap: oldRough,
    metalnessMap: oldRough,
  });
  const paint = new MeshStandardMaterial({ color: '#808080' });
  paint.name = 'Paint';
  const root = new Group();
  const near = new Group();
  near.name = 'near';
  near.add(new Mesh(box, wood), new Mesh(box, paint));
  root.add(near);
  return { root, wood, paint, oldMap, oldNormal, oldRough };
}

const copyOf = (root: Group) => instanceOf({ root, size: new Vector3() }, 'near');
const meshesOf = (o: Object3D) => {
  const out: Mesh[] = [];
  o.traverse((x) => x instanceof Mesh && out.push(x));
  return out;
};
const standard = (m: Mesh) => m.material as MeshStandardMaterial;
const hex = (m: Mesh) => `#${standard(m).color.getHexString()}`;

/** The Wood material skinned with `textures` (the way the hook hands them over: by the reference they were asked for). */
const wear = (skin: Partial<SkinMaterial>, textures: SkinTextures, tex = IMG) => ({
  skin: { materials: { Wood: { ...skin, tex } } } satisfies ItemSkin,
  loaded: new Map([[tex, textures]]),
});

const setup = () => {
  const m = cabinet();
  const copy = copyOf(m.root);
  const tinter = createTinter(copy, materialKeys(m.root));
  return { ...m, copy, tinter, meshes: meshesOf(copy) };
};

describe('skins on a placed copy', () => {
  it('costs nothing for a copy without tint, skin or glow: the shared materials stay', () => {
    const { tinter, meshes, wood, paint } = setup();
    tinter.set(undefined, undefined, new Map());
    expect(meshes.map((m) => m.material)).toEqual([wood, paint]);
  });

  it('makes one clone, only for the skinned material, and gives it a private texture over the shared picture', () => {
    const { tinter, meshes, wood, paint } = setup();
    const skin = picture();
    const w = wear({}, { map: skin });
    tinter.set(undefined, w.skin, w.loaded);

    expect(meshes[1].material).toBe(paint);
    const clone = standard(meshes[0]);
    expect(clone).not.toBe(wood);
    expect(clone.map).not.toBe(skin);
    expect(clone.map?.source).toBe(skin.source); // one picture, one GL texture
    expect(clone.map?.version).toBe(skin.version); // 0 would never upload
    expect(wood.map).not.toBe(clone.map); // the shared material is untouched
  });

  it('shares the picture between copies and keeps their transforms apart', () => {
    const m = cabinet();
    const skin = picture();
    const [a, b] = [copyOf(m.root), copyOf(m.root)].map((c) => ({
      c,
      t: createTinter(c, materialKeys(m.root)),
    }));
    a.t.set(
      undefined,
      { materials: { Wood: { tex: IMG, rep: [3, 3] } } },
      new Map([[IMG, { map: skin }]]),
    );
    b.t.set(
      undefined,
      { materials: { Wood: { tex: IMG, rep: [5, 5] } } },
      new Map([[IMG, { map: skin }]]),
    );
    const [ma, mb] = [standard(meshesOf(a.c)[0]).map, standard(meshesOf(b.c)[0]).map];
    expect(ma).not.toBe(mb);
    expect(ma?.source).toBe(mb?.source);
    expect(ma?.repeat.x).toBe(3);
    expect(mb?.repeat.x).toBe(5);
  });

  it('drops the old normal, roughness and metalness pictures unless the skin keeps them', () => {
    const { tinter, meshes, oldNormal, oldRough } = setup();
    const w = wear({}, { map: picture() });
    tinter.set(undefined, w.skin, w.loaded);
    const clone = standard(meshes[0]);
    expect([clone.normalMap, clone.roughnessMap, clone.metalnessMap]).toEqual([null, null, null]);
    expect(clone.metalness).toBe(0); // a metal factor meant for the dropped picture would make the new one a mirror

    const kept = wear({ keep: true }, { map: picture() });
    tinter.set(undefined, kept.skin, kept.loaded);
    expect(standard(meshes[0]).normalMap).toBe(oldNormal);
    expect(standard(meshes[0]).roughnessMap).toBe(oldRough);
  });

  it('uses the library roughness and normal pictures of a material reference', () => {
    const { tinter, meshes } = setup();
    const [map, roughnessMap, normalMap] = [picture(), picture(), picture()];
    const w = wear({}, { map, roughnessMap, normalMap }, MAT);
    tinter.set(undefined, w.skin, w.loaded);
    const clone = standard(meshes[0]);
    expect(clone.roughnessMap?.source).toBe(roughnessMap.source);
    expect(clone.normalMap?.source).toBe(normalMap.source);
    expect(clone.roughness).toBe(1);
    expect(clone.roughnessMap).not.toBe(roughnessMap); // the registry's texture is never put in a material
  });

  it('colours the picture with the tint of the material, white without one, a look in its own colour', () => {
    const { tinter, meshes } = setup();
    const textures = { map: picture() };
    const w = wear({}, textures);
    tinter.set(undefined, w.skin, w.loaded);
    expect(hex(meshes[0])).toBe('#ffffff'); // not the old base colour times the new picture twice

    tinter.set({ materials: { Wood: '#ff0000' } }, w.skin, w.loaded);
    expect(hex(meshes[0])).toBe('#ff0000');

    const look = wear({}, textures, 'look:wood');
    tinter.set(undefined, look.skin, look.loaded);
    expect(hex(meshes[0])).toBe('#c9a26b');
    tinter.set({ all: '#00ff00' }, look.skin, look.loaded);
    expect(hex(meshes[0])).toBe('#00ff00');
  });

  it('moves a picture without making a new texture or material when only repeat, turn, offset or colour change', () => {
    const { tinter, meshes } = setup();
    const textures = { map: picture() };
    const first = wear({ rep: [2, 2] }, textures);
    tinter.set(undefined, first.skin, first.loaded);
    const [mat, map] = [meshes[0].material, standard(meshes[0]).map];
    const next = wear({ rep: [4, 6], rot: 90, off: [0.25, 0.5] }, textures);
    tinter.set(undefined, next.skin, next.loaded);
    expect(meshes[0].material).toBe(mat);
    expect(standard(meshes[0]).map).toBe(map);
    expect(map?.repeat.toArray()).toEqual([4, -6]); // uv projection: v is flipped once
    expect(map?.offset.toArray()).toEqual([0.25, 0.5]);
    expect(map?.rotation).toBeCloseTo(-Math.PI / 2);
  });

  it('swaps in a new texture clone when the picture changes (the tier size) and frees the old one', () => {
    const { tinter, meshes } = setup();
    const [first, second] = [{ map: picture(1) }, { map: picture(2) }];
    const a = wear({}, first);
    tinter.set(undefined, a.skin, a.loaded);
    const old = standard(meshes[0]).map as Texture;
    let freed = 0;
    old.addEventListener('dispose', () => freed++);
    const b = wear({}, second);
    tinter.set(undefined, b.skin, b.loaded);
    expect(standard(meshes[0]).map?.source).toBe(second.map.source);
    expect(freed).toBe(1);
  });

  it('box projection ignores the uvs through one shared program and moves the pictures by their own transform', () => {
    const { tinter, meshes } = setup();
    const textures = { map: picture() };
    const w = wear({ proj: 'box', rep: [2, 2] }, textures);
    tinter.set(undefined, w.skin, w.loaded);
    const clone = standard(meshes[0]);
    expect(clone.customProgramCacheKey()).toBe(BOX_UV_KEY);
    expect(clone.map?.repeat.toArray()).toEqual([2, 2]);

    const back = wear({ rep: [2, 2] }, textures); // back to uv: the plain program again
    tinter.set(undefined, back.skin, back.loaded);
    expect(standard(meshes[0]).customProgramCacheKey()).not.toBe(BOX_UV_KEY);
  });

  it('box projection with keep gives the kept pictures the skin transform too, as private clones over the same pictures', () => {
    const { tinter, meshes, oldNormal } = setup();
    const w = wear({ proj: 'box', keep: true, rep: [2, 2] }, { map: picture() });
    tinter.set(undefined, w.skin, w.loaded);
    const clone = standard(meshes[0]);
    expect(clone.normalMap).not.toBe(oldNormal);
    expect(clone.normalMap?.source).toBe(oldNormal.source);
    expect(clone.normalMap?.repeat.toArray()).toEqual([2, 2]);
    expect(clone.roughnessMap).toBe(clone.metalnessMap); // one texture in the file, one clone
  });

  it('gives the shared material and its pictures back on reset, and frees the clone and its textures', () => {
    const { tinter, meshes, wood } = setup();
    const w = wear({}, { map: picture() });
    tinter.set(undefined, w.skin, w.loaded);
    const clone = standard(meshes[0]);
    const map = clone.map as Texture;
    const gone: string[] = [];
    clone.addEventListener('dispose', () => gone.push('material'));
    map.addEventListener('dispose', () => gone.push('texture'));

    tinter.set(undefined, undefined, new Map());
    expect(meshes[0].material).toBe(wood);
    expect(gone.sort()).toEqual(['material', 'texture']);
    expect(wood.normalMap).not.toBeNull();
  });

  it('frees everything on dispose', () => {
    const { tinter, meshes, wood } = setup();
    const w = wear({}, { map: picture() });
    tinter.set(undefined, w.skin, w.loaded);
    const map = standard(meshes[0]).map as Texture;
    let freed = 0;
    map.addEventListener('dispose', () => freed++);
    tinter.dispose();
    expect(meshes[0].material).toBe(wood);
    expect(freed).toBe(1);
  });

  it('keeps the original maps while the picture is not there (loading, missing, undecodable), and never blanks the material', () => {
    const { tinter, meshes, wood, oldMap } = setup();
    const { skin } = wear({}, { map: picture() });
    tinter.set(undefined, skin, new Map());
    expect(meshes[0].material).toBe(wood);
    expect(wood.map).toBe(oldMap);

    tinter.set({ materials: { Wood: '#112233' } }, skin, new Map()); // a tint alone still works, on the original picture
    expect(standard(meshes[0]).map).toBe(oldMap);
    expect(hex(meshes[0])).toBe('#112233'); // the base colour is white: the tint multiplies it unchanged
  });

  it('takes the skin off but keeps the tint: original pictures again, the tint colour', () => {
    const { tinter, meshes, oldMap, oldNormal } = setup();
    const w = wear({}, { map: picture() });
    tinter.set({ materials: { Wood: '#ff0000' } }, w.skin, w.loaded);
    tinter.set({ materials: { Wood: '#ff0000' } }, undefined, new Map());
    const clone = standard(meshes[0]);
    expect([clone.map, clone.normalMap]).toEqual([oldMap, oldNormal]);
    expect(clone.metalness).toBe(1);
    expect(hex(meshes[0])).toBe('#ff0000');
  });

  it('skips a material that has no picture slot or colour, and leaves transparency and emissive alone', () => {
    const normal = new MeshNormalMaterial();
    normal.name = 'Odd';
    const glass = new MeshStandardMaterial({
      transparent: true,
      opacity: 0.4,
      emissive: '#112233',
    });
    glass.name = 'Glass';
    const flat = new MeshBasicMaterial();
    flat.name = 'Flat';
    const root = new Group();
    root.add(new Mesh(box, normal), new Mesh(box, glass), new Mesh(box, flat));
    const copy = copyOf(root);
    const tinter = createTinter(copy, materialKeys(root));
    const textures = { map: picture() };
    const skins: ItemSkin = {
      materials: { Odd: { tex: IMG }, Glass: { tex: IMG }, Flat: { tex: IMG } },
    };
    tinter.set(undefined, skins, new Map([[IMG, textures]]));
    const [a, b, c] = meshesOf(copy);
    expect(a.material).toBe(normal);
    expect(standard(b).transparent).toBe(true);
    expect(standard(b).opacity).toBe(0.4);
    expect(`#${standard(b).emissive.getHexString()}`).toBe('#112233');
    expect((c.material as MeshBasicMaterial).map?.source).toBe(textures.map.source);
  });

  it('does not touch the shared materials of a template that other copies use', () => {
    const m = cabinet();
    const [mine, other] = [copyOf(m.root), copyOf(m.root)];
    const tinter = createTinter(mine, materialKeys(m.root));
    const w = wear({}, { map: picture() });
    tinter.set(undefined, w.skin, w.loaded);
    expect(meshesOf(other).map((x: Mesh) => x.material as Material)).toEqual([m.wood, m.paint]);
    expect(m.wood.map).toBe(m.oldMap);
    expect(m.wood.metalness).toBe(1);
  });
});
