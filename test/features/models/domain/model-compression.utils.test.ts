import { describe, expect, it } from 'vitest';
import {
  blobNeedsDecoding,
  compressionOf,
  compressionOfGlb,
  needsDecoder,
} from '@/features/models/domain/model-compression.utils';
import { glb } from './model-files.fixture';
import { dracoWebpGlb, IKEA_EXTENSIONS } from './model-draco.fixture';

describe('compressionOf', () => {
  it('reads Draco, meshopt and KTX2 from the used and the required extensions', () => {
    expect(compressionOf({ extensionsUsed: ['KHR_draco_mesh_compression'] })).toEqual({
      draco: true,
      meshopt: false,
      ktx2: false,
    });
    expect(compressionOf({ extensionsRequired: ['EXT_meshopt_compression'] }).meshopt).toBe(true);
    expect(compressionOf({ extensionsUsed: ['KHR_meshopt_compression'] }).meshopt).toBe(true);
    expect(compressionOf({ extensionsRequired: ['KHR_texture_basisu'] }).ktx2).toBe(true);
  });

  it('says nothing is compressed for WebP pictures, ordinary extensions and anything that is not an object', () => {
    const none = { draco: false, meshopt: false, ktx2: false };

    expect(
      compressionOf({
        extensionsRequired: ['EXT_texture_webp', 'KHR_materials_emissive_strength'],
      }),
    ).toEqual(none);
    expect(compressionOf({})).toEqual(none);
    expect(compressionOf(null)).toEqual(none);
    expect(compressionOf('KHR_draco_mesh_compression')).toEqual(none);
    expect(compressionOf({ extensionsUsed: 'KHR_draco_mesh_compression' })).toEqual(none);
  });
});

describe('compressionOfGlb', () => {
  it('reads the declaration of an IKEA style file: Draco geometry and WebP pictures', () => {
    const c = compressionOfGlb(dracoWebpGlb());

    expect(c).toEqual({ draco: true, meshopt: false, ktx2: false });
    expect(IKEA_EXTENSIONS).toContain('EXT_texture_webp');
  });

  it('accepts an ArrayBuffer and a view into a bigger buffer', () => {
    const file = dracoWebpGlb();
    const inside = new Uint8Array(file.length + 8);
    inside.set(file, 8);

    expect(compressionOfGlb(file.slice().buffer).draco).toBe(true);
    expect(compressionOfGlb(inside.subarray(8)).draco).toBe(true);
  });

  it('answers none for a plain model, a cut file, a .gltf text and a JSON chunk longer than the file', () => {
    const none = { draco: false, meshopt: false, ktx2: false };
    const cut = dracoWebpGlb().slice(0, 40);

    expect(compressionOfGlb(glb())).toEqual(none);
    expect(compressionOfGlb(cut)).toEqual(none);
    expect(
      compressionOfGlb(
        new TextEncoder().encode('{"extensionsUsed":["KHR_draco_mesh_compression"]}'),
      ),
    ).toEqual(none);
    expect(compressionOfGlb(new Uint8Array(4))).toEqual(none);
  });
});

describe('needsDecoder and blobNeedsDecoding', () => {
  it('needs a decoder for Draco and meshopt, not for KTX2 (which is refused) or nothing', () => {
    expect(needsDecoder({ draco: true, meshopt: false, ktx2: false })).toBe(true);
    expect(needsDecoder({ draco: false, meshopt: true, ktx2: false })).toBe(true);
    expect(needsDecoder({ draco: false, meshopt: false, ktx2: true })).toBe(false);
    expect(needsDecoder({ draco: false, meshopt: false, ktx2: false })).toBe(false);
  });

  it('reads a file blob: a Draco model needs decoding, a plain one and a text file do not', async () => {
    const draco = new Blob([new Uint8Array(dracoWebpGlb())]);
    const plain = new Blob([new Uint8Array(glb())]);
    const text = new Blob(['hello, this is not a model at all']);

    expect(await blobNeedsDecoding(draco)).toBe(true);
    expect(await blobNeedsDecoding(plain)).toBe(false);
    expect(await blobNeedsDecoding(text)).toBe(false);
    expect(await blobNeedsDecoding(new Blob([]))).toBe(false);
  });
});
