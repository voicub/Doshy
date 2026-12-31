import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { instanceOf } from '@/features/models/domain/model-load.utils';
import {
  createTinter,
  listGlowCandidates,
  listMaterials,
  materialKeys,
  tintedColour,
} from '@/features/models/domain/model-tint-apply.utils';

const box = new BoxGeometry(1, 1, 1);
const picture = new Texture();

/** A sofa the way the import optimiser leaves it: "near" and "far" groups, one mesh per material; the far group lost the legs. */
function sofa(names: string[] = ['Fabric', 'Legs', '', '']) {
  const mats = names.map((name, i) => {
    const m = new MeshStandardMaterial({ color: i === 0 ? '#ffffff' : '#808080' });
    m.name = name;
    if (i === 0) m.map = picture;
    return m;
  });
  const root = new Group();
  const [near, far] = [new Group(), new Group()];
  near.name = 'near';
  far.name = 'far';
  for (const m of mats) near.add(new Mesh(box, m));
  for (const m of mats.filter((_, i) => i !== 1)) far.add(new Mesh(box, m));
  root.add(near, far);
  return { root, mats };
}

const meshesOf = (o: Object3D) => {
  const out: Mesh[] = [];
  o.traverse((x) => x instanceof Mesh && out.push(x));
  return out;
};
const keyList = (root: Group) => [...materialKeys(root).values()];

describe('materialKeys', () => {
  it('uses the material name, "Material n" for a missing name and a number after a repeated name', () => {
    const { root } = sofa(['Wood', 'Wood', '', 'Wood']);
    expect(keyList(root)).toEqual(['Wood', 'Wood 2', 'Material 1', 'Wood 3']);
  });

  it('never gives two materials the same key, even when a name looks like a made-up key', () => {
    const { root } = sofa(['Wood 2', 'Wood', 'Wood', '']);
    const keys = keyList(root);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys[0]).toBe('Wood 2');
  });

  it('is the same for the same model read again, and does not depend on the far group', () => {
    const [a, b] = [sofa(), sofa()];
    expect(keyList(a.root)).toEqual(keyList(b.root));
    expect(keyList(a.root)).toEqual(['Fabric', 'Legs', 'Material 1', 'Material 2']);
  });

  it('reads a file without near and far groups from the whole model', () => {
    const root = new Group();
    const m = new MeshStandardMaterial();
    m.name = 'Only';
    root.add(new Mesh(box, m));
    expect(keyList(root)).toEqual(['Only']);
  });
});

describe('listMaterials', () => {
  it('gives each material its key, its own colour and its picture', () => {
    const { root } = sofa();
    const list = listMaterials(root);
    expect(list.map((m) => [m.key, m.hex, m.map === picture])).toEqual([
      ['Fabric', '#ffffff', true],
      ['Legs', '#808080', false],
      ['Material 1', '#808080', false],
      ['Material 2', '#808080', false],
    ]);
  });
});

describe('tintedColour', () => {
  it('replaces the colour of a plain material', () => {
    const out = tintedColour(new Color('#808080'), false, '#00ff00');
    expect(`#${out.getHexString()}`).toBe('#00ff00');
  });

  it('multiplies the colour into a textured material: white leaves it, black blacks it out, a colour darkens each channel', () => {
    const base = new Color('#808080');
    expect(`#${tintedColour(base, true, '#ffffff').getHexString()}`).toBe('#808080');
    expect(`#${tintedColour(base, true, '#000000').getHexString()}`).toBe('#000000');
    const green = tintedColour(new Color('#ffffff'), true, '#40c060');
    expect(`#${green.getHexString()}`).toBe('#40c060');
    const mixed = tintedColour(base, true, '#ff0000');
    expect(mixed.g).toBe(0);
    expect(mixed.r).toBeCloseTo(base.r, 6);
  });
});

describe('createTinter', () => {
  const setup = (far = false) => {
    const model = sofa();
    const keys = materialKeys(model.root);
    const copy = instanceOf({ root: model.root, size: new Vector3() }, far ? 'far' : 'near');
    return { ...model, keys, copy, meshes: meshesOf(copy) };
  };
  const matOf = (m: Mesh) => m.material as MeshStandardMaterial;
  const hex = (m: Mesh) => `#${matOf(m).color.getHexString()}`;

  it('leaves a copy that is never painted on the shared materials', () => {
    const { copy, mats } = setup();
    createTinter(copy, materialKeys(copy));
    expect(meshesOf(copy).map((m) => m.material)).toEqual(mats);
  });

  it('paints a plain material with the colour and multiplies a textured one, per material before the whole model', () => {
    const { copy, keys, meshes, mats } = setup();
    const tinter = createTinter(copy, keys);

    tinter.set({ all: '#00ff00', materials: { Legs: '#ff0000' } });

    expect(hex(meshes[0])).toBe('#00ff00'); // Fabric: white base times green
    expect(hex(meshes[1])).toBe('#ff0000'); // Legs: its own colour
    expect(hex(meshes[2])).toBe('#00ff00'); // unnamed: the whole model
    expect(mats.map((m) => `#${m.color.getHexString()}`)).toEqual([
      '#ffffff',
      '#808080',
      '#808080',
      '#808080',
    ]); // the shared materials, and so every other copy, are untouched
  });

  it('keeps the specular gain of a metal on the private clone (three resets the defines on copy)', () => {
    const { copy, keys, meshes, mats } = setup();
    mats[1].defines = { ...mats[1].defines, SPEC_ENV_GAIN: '2.20' };
    createTinter(copy, keys).set({ all: '#112233' });
    expect(matOf(meshes[1])).not.toBe(mats[1]);
    expect(matOf(meshes[1]).defines?.SPEC_ENV_GAIN).toBe('2.20');
  });

  it('costs no extra meshes, shares the pictures and builds each clone once however often the colour changes', () => {
    const { copy, keys, meshes } = setup();
    const before = meshesOf(copy).length;
    const tinter = createTinter(copy, keys);

    tinter.set({ all: '#112233' });
    const first = meshes.map((m) => m.material);
    tinter.set({ all: '#445566' });
    tinter.set({ all: '#778899', materials: { Legs: '#010203' } });

    expect(meshesOf(copy)).toHaveLength(before);
    expect(meshes.map((m) => m.material)).toEqual(first);
    expect(matOf(meshes[0]).map).toBe(picture);
    expect(new Set(first).size).toBe(first.length);
  });

  it('gives a material back when its colour is cleared, and all of them on dispose, freeing the clones', () => {
    const { copy, keys, meshes, mats } = setup();
    const tinter = createTinter(copy, keys);
    const freed: Material[] = [];
    tinter.set({ all: '#112233' });
    for (const m of meshes)
      (m.material as Material).addEventListener('dispose', () =>
        freed.push(m.material as Material),
      );

    tinter.set({ materials: { Legs: '#abcdef' } });
    expect(meshes[0].material).toBe(mats[0]);
    expect(meshes[1].material).not.toBe(mats[1]);

    tinter.dispose();
    expect(meshes.map((m) => m.material)).toEqual(mats);
    expect(freed).toHaveLength(4);
  });

  it('can be set again after dispose (a strict-mode remount)', () => {
    const { copy, keys, meshes } = setup();
    const tinter = createTinter(copy, keys);
    tinter.set({ all: '#112233' });
    tinter.dispose();
    tinter.set({ all: '#445566' });
    expect(hex(meshes[1])).toBe('#445566');
  });

  it('ignores a material key the model does not have, and a colour that is not valid', () => {
    const { copy, keys, meshes, mats } = setup();
    const tinter = createTinter(copy, keys);
    tinter.set({ materials: { Gone: '#ffffff' }, all: 'not a colour' });
    expect(meshes.map((m) => m.material)).toEqual(mats);
  });

  it('keys the far level by the same names as the near one', () => {
    const { copy, keys, meshes } = setup(true);
    createTinter(copy, keys).set({ materials: { 'Material 1': '#102030' } });
    expect(meshes).toHaveLength(3);
    expect(hex(meshes[1])).toBe('#102030');
  });

  it('ten differently coloured copies of one model: ten private clones per material, the same meshes per copy, one set of pictures', () => {
    const model = sofa();
    const keys = materialKeys(model.root);
    const copies = Array.from({ length: 10 }, (_, i) => {
      const copy = instanceOf({ root: model.root, size: new Vector3() }, 'near');
      createTinter(copy, keys).set({ all: `#${(i * 20 + 16).toString(16).padStart(2, '0')}4080` });
      return meshesOf(copy);
    });
    const materials = new Set(copies.flatMap((ms) => ms.map((m) => m.material)));
    const pictures = new Set(
      [...materials].flatMap((m) =>
        (m as MeshStandardMaterial).map ? [(m as MeshStandardMaterial).map] : [],
      ),
    );
    expect(copies.every((ms) => ms.length === 4)).toBe(true);
    expect(materials.size).toBe(40);
    expect(pictures.size).toBe(1);
  });
});

describe('glowing materials of a model light', () => {
  /** A table lamp the way the optimiser leaves it: a base, a shade that is a separate material and a bulb, near and far groups. */
  function lamp() {
    const base = new MeshStandardMaterial({ color: '#202020' });
    base.name = 'Base';
    const shade = new MeshStandardMaterial({ color: '#f4ead0' });
    shade.name = 'Shade';
    const bulb = new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffcc66' });
    bulb.name = 'Bulb';
    const root = new Group();
    const [near, far] = [new Group(), new Group()];
    near.name = 'near';
    far.name = 'far';
    for (const m of [base, shade, bulb]) near.add(new Mesh(box, m));
    for (const m of [base, shade]) far.add(new Mesh(box, m));
    root.add(near, far);
    return { root, base, shade, bulb };
  }
  const copyOf = (root: Group, level: 'near' | 'far' = 'near') =>
    instanceOf({ root, size: new Vector3() }, level);

  it('lists the materials that can glow with their colour and whether the file already marks them emissive', () => {
    const { root } = lamp();
    expect(listGlowCandidates(root)).toEqual([
      { key: 'Base', hex: '#202020', emissive: false },
      { key: 'Shade', hex: '#f4ead0', emissive: false },
      { key: 'Bulb', hex: '#ffffff', emissive: true },
    ]);
  });

  it('gives the copy its own clone of each glowing material once the tinter is set, and nothing before', () => {
    const { root, shade } = lamp();
    const copy = copyOf(root);
    const tinter = createTinter(copy, materialKeys(root), ['Shade']);
    expect(tinter.glow).toHaveLength(0);
    expect(meshesOf(copy)[1].material).toBe(shade);

    tinter.set(undefined);

    expect(tinter.glow).toHaveLength(1);
    const clone = meshesOf(copy)[1].material as MeshStandardMaterial;
    expect(clone).toBe(tinter.glow[0]);
    expect(clone).not.toBe(shade);
    expect(`#${clone.color.getHexString()}`).toBe('#f4ead0');
    expect(meshesOf(copy)[0].material).not.toBe(clone); // the base is not a glowing material: still shared
  });

  it('lets the light write the colour and level into the clone without touching the shared material or other copies', () => {
    const { root, shade } = lamp();
    const [a, b] = [copyOf(root), copyOf(root)];
    const lit = createTinter(a, materialKeys(root), ['Shade']);
    lit.set(undefined);
    const clone = lit.glow[0] as MeshStandardMaterial;
    clone.emissive.set('#ff0000');
    clone.emissiveIntensity = 1.4;
    expect(shade.emissiveIntensity).toBe(1);
    expect(shade.emissive.getHexString()).toBe('000000');
    expect((meshesOf(b)[1].material as MeshStandardMaterial).emissiveIntensity).toBe(1);
  });

  it('keeps the glowing clone when a colour is tinted and cleared, and tints it like any material', () => {
    const { root } = lamp();
    const copy = copyOf(root);
    const tinter = createTinter(copy, materialKeys(root), ['Shade']);
    tinter.set({ materials: { Shade: '#00ff00' } });
    const clone = tinter.glow[0] as MeshStandardMaterial;
    expect(`#${clone.color.getHexString()}`).toBe('#00ff00');
    tinter.set(undefined);
    expect(meshesOf(copy)[1].material).toBe(clone); // still the glowing clone
    expect(`#${clone.color.getHexString()}`).toBe('#f4ead0'); // its own colour again
  });

  it('adds no meshes and no shader: the far group of a lamp at Eco is driven through the same material', () => {
    const { root } = lamp();
    const copy = copyOf(root, 'far');
    const tinter = createTinter(copy, materialKeys(root), ['Shade']);
    tinter.set(undefined);
    expect(meshesOf(copy)).toHaveLength(2);
    expect(meshesOf(copy)[1].material).toBe(tinter.glow[0]);
  });

  it('gives the shared materials back and frees the clone on dispose; a key the model does not have glows nothing', () => {
    const { root, shade } = lamp();
    const copy = copyOf(root);
    const tinter = createTinter(copy, materialKeys(root), ['Gone', 'Shade']);
    tinter.set(undefined);
    expect(tinter.glow).toHaveLength(1);
    let freed = 0;
    tinter.glow[0].addEventListener('dispose', () => freed++);
    tinter.dispose();
    expect(meshesOf(copy)[1].material).toBe(shade);
    expect(freed).toBe(1);
  });

  it('a model with no glow keys makes no clone at all', () => {
    const { root } = lamp();
    const tinter = createTinter(copyOf(root), materialKeys(root), []);
    tinter.set(undefined);
    expect(tinter.glow).toHaveLength(0);
  });
});

describe('surface (glossiness and metal) of a copy', () => {
  const std = (m: Material) => m as MeshStandardMaterial;
  const setup = () => {
    const { root, mats } = sofa(['Fabric', 'Legs']);
    (mats[0] as MeshStandardMaterial).roughness = 0.9;
    (mats[1] as MeshStandardMaterial).metalness = 0.2;
    const copy = instanceOf({ root, size: new Vector3() }, 'near');
    return { mats, copy, tinter: createTinter(copy, materialKeys(root)) };
  };

  it('makes a private clone, writes roughness and metalness there and leaves the shared material alone', () => {
    const { mats, copy, tinter } = setup();
    tinter.set(undefined, undefined, undefined, { rough: 0.3, materials: { Legs: { metal: 1 } } });
    const [fabric, legs] = meshesOf(copy).map((m) => std(m.material as Material));
    expect(fabric).not.toBe(mats[0]);
    expect([fabric.roughness, fabric.metalness]).toEqual([0.3, 0]);
    expect([legs.roughness, legs.metalness]).toEqual([0.3, 1]);
    expect(std(mats[0]).roughness).toBe(0.9);
    expect(std(mats[1]).metalness).toBe(0.2);
  });

  it('writes numbers into the same clone on a change and puts a cleared field back to the base value', () => {
    const { copy, tinter } = setup();
    tinter.set(undefined, undefined, undefined, { rough: 0.3, metal: 0.5 });
    const first = meshesOf(copy)[0].material;
    tinter.set(undefined, undefined, undefined, { metal: 0.6 });
    const clone = std(meshesOf(copy)[0].material as Material);
    expect(clone).toBe(first);
    expect([clone.roughness, clone.metalness]).toEqual([0.9, 0.6]);
  });

  it('releases the clone when nothing tweaks, tints or skins the material any more', () => {
    const { mats, copy, tinter } = setup();
    tinter.set(undefined, undefined, undefined, { rough: 0.3 });
    let freed = 0;
    (meshesOf(copy)[0].material as Material).addEventListener('dispose', () => freed++);
    tinter.set(undefined, undefined, undefined, undefined);
    expect(meshesOf(copy)[0].material).toBe(mats[0]);
    expect(freed).toBe(1);
  });

  it('keeps the clone of a tinted material and restores its finish when the tweak goes', () => {
    const { copy, tinter } = setup();
    tinter.set({ all: '#ff0000' }, undefined, undefined, { rough: 0.1 });
    const clone = std(meshesOf(copy)[0].material as Material);
    expect(clone.roughness).toBe(0.1);
    tinter.set({ all: '#ff0000' }, undefined, undefined, undefined);
    expect(std(meshesOf(copy)[0].material as Material)).toBe(clone);
    expect(clone.roughness).toBe(0.9);
  });

  it('makes no clone at all when nothing is tweaked', () => {
    const { mats, copy, tinter } = setup();
    tinter.set(undefined);
    expect(meshesOf(copy).map((m) => m.material)).toEqual([mats[0], mats[1]]);
  });
});
