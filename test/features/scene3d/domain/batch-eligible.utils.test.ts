import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Texture,
} from 'three';
import {
  attributeSignature,
  batchKey,
  batchable,
  canBatchItem,
  fitsInstanceColour,
  textureUnits,
} from '@/features/scene3d/domain/batch-eligible.utils';

const limits = { maxTextures: 16, pointShadows: 9 };
const geo = () => new BoxGeometry(1, 1, 1);

describe('textureUnits', () => {
  it('counts the pictures a material samples', () => {
    expect(textureUnits(new MeshStandardMaterial())).toBe(0);
    expect(
      textureUnits(new MeshStandardMaterial({ map: new Texture(), roughnessMap: new Texture() })),
    ).toBe(2);
  });
});

describe('batchable', () => {
  it('takes a plain opaque standard material and a box with its six face groups', () => {
    expect(batchable(new MeshStandardMaterial(), geo(), limits)).toBe(true);
    expect(geo().groups.length).toBe(6);
  });

  it('refuses see-through, alpha tested, transmissive and other material types', () => {
    expect(batchable(new MeshStandardMaterial({ transparent: true }), geo(), limits)).toBe(false);
    expect(batchable(new MeshStandardMaterial({ alphaTest: 0.5 }), geo(), limits)).toBe(false);
    expect(batchable(new MeshPhysicalMaterial({ transmission: 1 }), geo(), limits)).toBe(false);
    expect(batchable(new MeshBasicMaterial(), geo(), limits)).toBe(false);
    expect(batchable([new MeshStandardMaterial()], geo(), limits)).toBe(false);
    expect(batchable(undefined, geo(), limits)).toBe(false);
  });

  it('refuses a material that opts out', () => {
    const m = new MeshStandardMaterial();
    m.userData.noBatch = true;
    expect(batchable(m, geo(), limits)).toBe(false);
  });

  it('keeps the shader inside the texture units: the batch adds two samplers to every lit material', () => {
    const maps = (n: number) =>
      new MeshStandardMaterial(
        Object.fromEntries(
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']
            .slice(0, n)
            .map((k) => [k, new Texture()]),
        ),
      );
    // 2 maps + 2 batch + 3 scene + 9 point shadows = 16: fits; a third does not
    expect(batchable(maps(2), geo(), limits)).toBe(true);
    expect(batchable(maps(3), geo(), limits)).toBe(false);
    // without point shadows (Eco, Light) four maps fit
    expect(batchable(maps(4), geo(), { maxTextures: 16, pointShadows: 0 })).toBe(true);
    // a device with more units takes more
    expect(batchable(maps(5), geo(), { maxTextures: 32, pointShadows: 9 })).toBe(true);
  });
});

describe('fitsInstanceColour', () => {
  it('needs one more texture unit than plain batching', () => {
    const maps = (n: number) =>
      new MeshStandardMaterial(
        Object.fromEntries(
          ['map', 'normalMap', 'roughnessMap'].slice(0, n).map((k) => [k, new Texture()]),
        ),
      );
    // 2 maps + 3 batch + 3 scene + 9 point shadows = 16 fits; 3 maps do not, though they batch without colours
    expect(fitsInstanceColour(maps(1), limits)).toBe(true);
    expect(fitsInstanceColour(maps(2), limits)).toBe(false);
    expect(batchable(maps(2), geo(), limits)).toBe(true);
  });
  it('puts the colour in the key when instances cannot carry it', () => {
    const g = geo();
    const red = new MeshStandardMaterial({ color: '#ff0000' });
    const blue = new MeshStandardMaterial({ color: '#0000ff' });
    expect(batchKey(red, g, true, true, true)).toBe(batchKey(blue, g, true, true, true));
    expect(batchKey(red, g, true, true, false)).not.toBe(batchKey(blue, g, true, true, false));
  });
});

describe('batch grouping', () => {
  it('keys a batch by material, shadow flags and attribute layout', () => {
    const m = new MeshStandardMaterial();
    const g = geo();
    const key = batchKey(m, g, true, true);
    expect(batchKey(m, geo(), true, true)).toBe(key);
    expect(batchKey(m, g, false, true)).not.toBe(key);
    // another colour of the same look is the same batch (each instance carries its colour); another look is not
    expect(batchKey(new MeshStandardMaterial({ color: '#ff0000' }), g, true, true)).toBe(key);
    expect(batchKey(new MeshStandardMaterial({ roughness: 0.2 }), g, true, true)).not.toBe(key);
    expect(batchKey(new MeshStandardMaterial({ map: new Texture() }), g, true, true)).not.toBe(key);
    const tiled = new MeshStandardMaterial();
    tiled.userData.pbrTile = 1.5;
    expect(batchKey(tiled, g, true, true)).not.toBe(key);
  });

  it('separates geometries whose attributes differ', () => {
    const plain = geo();
    const extra = geo();
    extra.setAttribute(
      'pbrP',
      new BufferAttribute(new Float32Array(extra.attributes.position.count * 4), 4),
    );
    expect(attributeSignature(plain)).not.toBe(attributeSignature(extra));
    const unindexed = new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array(9), 3),
    );
    expect(attributeSignature(unindexed).startsWith('n|')).toBe(true);
    expect(attributeSignature(plain).startsWith('i|')).toBe(true);
  });
});

describe('canBatchItem', () => {
  const base = { edit: false, interactive: false, desk: false, rides: false, rack: false };
  it('batches a still piece nobody picks', () => {
    expect(canBatchItem(base)).toBe(true);
  });
  it('never batches what the pointer picks in the live view, but does in the editing views', () => {
    expect(canBatchItem({ ...base, interactive: true })).toBe(false);
    expect(canBatchItem({ ...base, interactive: true, edit: true })).toBe(true);
  });
  it('never batches a desk, a piece riding one, or a rack', () => {
    expect(canBatchItem({ ...base, desk: true })).toBe(false);
    expect(canBatchItem({ ...base, rides: true, edit: true })).toBe(false);
    expect(canBatchItem({ ...base, rack: true })).toBe(false);
  });
});
