import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parseModel } from '@/features/models/domain/model-load.utils';
import { DRACO_PATH, decodeProblem } from '@/features/models/domain/model-loader.utils';
import { glb } from './model-files.fixture';
import { dracoWebpGlb, NO_PICTURE } from './model-draco.fixture';

// The decoder is replaced by a fake that records how it was set up and answers with the quad the fixture encodes: a worker and WebAssembly are a browser's job
// (verified in a browser with the owner's real files, docs/models.md); what is tested here is that every model reading goes through the shared loader and that it
// is configured with the right decoder, only for files that declare the extension.
const fake = vi.hoisted(() => ({
  made: 0,
  disposed: 0,
  paths: [] as unknown[],
  limits: [] as number[],
  fail: '' as string,
}));

vi.mock('three/examples/jsm/loaders/DRACOLoader.js', async () => {
  const { BufferGeometry: Geometry, Float32BufferAttribute: Attribute } = await import('three');
  class DRACOLoader {
    constructor() {
      fake.made++;
    }
    setDecoderPath(path: unknown) {
      fake.paths.push(path);
      return this;
    }
    setWorkerLimit(n: number) {
      fake.limits.push(n);
      return this;
    }
    preload() {}
    dispose() {
      fake.disposed++;
    }
    decodeDracoFile(
      _buffer: ArrayBuffer,
      done: (g: BufferGeometry) => void,
      _map: unknown,
      _types: unknown,
      _space: unknown,
      fail: (e: Error) => void,
    ) {
      if (fake.fail) return fail(new Error(fake.fail));
      const g = new Geometry();
      g.setAttribute('position', new Attribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
      g.setAttribute('normal', new Attribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      g.setAttribute('uv', new Attribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return done(g);
    }
  }
  return { DRACOLoader };
});

const bufferOf = (u8: Uint8Array): ArrayBuffer => u8.slice().buffer;

beforeEach(() => {
  fake.made = fake.disposed = 0;
  fake.paths = [];
  fake.limits = [];
  fake.fail = '';
});
afterEach(() => vi.unstubAllGlobals());

describe('the shared loader and a Draco model', () => {
  it('reads an IKEA style file (Draco geometry, WebP picture): upright, on the floor, in its own size', async () => {
    const tpl = await parseModel(bufferOf(dracoWebpGlb(NO_PICTURE)), 'glb');

    expect(tpl.size.toArray()).toEqual([1, 1, 0]);
    expect(fake.made).toBe(1);
  });

  it('serves the decoder from this app: the wrapper and the wasm under /draco/, no folder to guess', async () => {
    await parseModel(bufferOf(dracoWebpGlb(NO_PICTURE)), 'glb');

    expect(fake.paths).toEqual([
      { js: '/draco/draco_wasm_wrapper.js', wasm: '/draco/draco_decoder.wasm' },
    ]);
    expect(DRACO_PATH).toBe('/draco/');
  });

  it('puts Home Assistant ingress prefix in front of the decoder addresses', async () => {
    vi.stubGlobal('window', { __DOSHY_BASE__: '/api/hassio_ingress/token1' });

    await parseModel(bufferOf(dracoWebpGlb(NO_PICTURE)), 'glb');

    expect(fake.paths).toEqual([
      {
        js: '/api/hassio_ingress/token1/draco/draco_wasm_wrapper.js',
        wasm: '/api/hassio_ingress/token1/draco/draco_decoder.wasm',
      },
    ]);
  });

  it('limits the decoder workers and ends them when the model is read, also when reading fails', async () => {
    await parseModel(bufferOf(dracoWebpGlb(NO_PICTURE)), 'glb');
    fake.fail = 'broken';
    await expect(parseModel(bufferOf(dracoWebpGlb(NO_PICTURE)), 'glb')).rejects.toThrow();

    expect(fake.limits).toEqual([2, 2]);
    expect(fake.disposed).toBe(2);
  });

  it('never loads the decoder for a model that is not compressed', async () => {
    await parseModel(bufferOf(glb()), 'glb');

    expect(fake.made).toBe(0);
  });

  it('says what failed and what to do when the compressed geometry cannot be decoded', async () => {
    fake.fail = 'THREE.DRACOLoader: Failed to fetch the decoder';

    const failed = parseModel(bufferOf(dracoWebpGlb(NO_PICTURE)), 'glb');

    await expect(failed).rejects.toThrow(
      "This model's compressed geometry could not be decoded: Failed to fetch the decoder. Export it again without compression",
    );
  });

  it('refuses KTX2 pictures with the one sentence that says what to export instead', async () => {
    const ktx2 = glb({
      extensionsUsed: ['KHR_texture_basisu'],
      extensionsRequired: ['KHR_texture_basisu'],
    });

    await expect(parseModel(bufferOf(ktx2), 'glb')).rejects.toThrow(
      'KTX2 texture compression, which this app cannot read. Export it again with PNG, JPEG or WebP pictures',
    );
  });

  it('decodeProblem names the reason when there is one and stays a whole sentence when there is not', () => {
    expect(decodeProblem('boom')).toContain('could not be decoded: boom.');
    expect(decodeProblem('')).toContain('could not be decoded. Export it again');
  });
});

describe('the shared loader and a meshopt model', () => {
  it('gives the loader the meshopt decoder, and only for a file that declares it', async () => {
    const set = vi.spyOn(GLTFLoader.prototype, 'setMeshoptDecoder');
    const meshopt = glb({
      extensionsUsed: ['EXT_meshopt_compression'],
      extensionsRequired: ['EXT_meshopt_compression'],
    });

    await parseModel(bufferOf(meshopt), 'glb');
    await parseModel(bufferOf(glb()), 'glb');

    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0]).toHaveProperty('decodeGltfBuffer');
  });
});

describe('the decoder files this app serves', () => {
  const root = process.cwd();
  const copies = ['draco_wasm_wrapper.js', 'draco_decoder.wasm'];

  it('are exactly the glTF build that ships with three (a new three needs a new copy)', () => {
    for (const name of copies) {
      const mine = readFileSync(join(root, 'public/draco', name));
      const theirs = readFileSync(
        join(root, 'node_modules/three/examples/jsm/libs/draco/gltf', name),
      );

      expect(mine.equals(theirs), name).toBe(true);
    }
  });

  it('come with the Draco licence next to them', () => {
    const licence = join(root, 'public/draco/LICENSE.txt');

    expect(existsSync(licence)).toBe(true);
    expect(readFileSync(licence, 'utf8')).toContain('Apache License');
    expect(readFileSync(licence, 'utf8')).toContain('Version 2.0');
  });
});
