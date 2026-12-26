import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { validateGlb } from '@/features/models/domain/glb.utils';
import { emptyFileCredit } from '@/features/models/domain/model-file-credit.utils';
import { MAX_LOCAL_BYTES } from '@/features/models/domain/model-file.utils';
import type { Failure, ImportOk } from '@/features/models/domain/model-library.model';
import type { FileCredit } from '@/features/models/domain/model-source.model';
import { enc, glb, gltfDoc, gltfZip, TRIANGLE } from '@test/features/models/domain/model-files.fixture';
import { FakeSketchfabGateway } from '@test/features/models/domain/sketchfab.gateway.fake';
import { FakeModelSource } from './model-source.fake';

const credit = (over: Partial<FileCredit> = {}): FileCredit => ({
  ...emptyFileCredit('Oak table'),
  confirmed: true,
  ...over,
});
const library = () =>
  new ModelLibraryUseCase(
    new FakeSketchfabGateway(),
    new ModelSourceRegistry([new FakeModelSource('sketchfab', true)]),
  );
const okOf = (r: ImportOk | Failure): ImportOk => {
  if ('error' in r) throw new Error(r.error.message);
  return r;
};
const failOf = (r: ImportOk | Failure): Failure => {
  if (!('error' in r)) throw new Error('expected a failure');
  return r;
};
const hash16 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex').slice(0, 16);

/** A buffer that claims to be bigger than it is, so the cap is tested without holding 100 MB. */
class Huge extends Uint8Array {
  override get byteLength(): number {
    return MAX_LOCAL_BYTES + 1;
  }
}

const embedded = () =>
  enc(
    gltfDoc({
      images: [],
      textures: [],
      materials: [{ pbrMetallicRoughness: {} }],
      buffers: [
        {
          byteLength: 36,
          uri: `data:application/octet-stream;base64,${Buffer.from(TRIANGLE).toString('base64')}`,
        },
      ],
    }),
  );

describe('ModelLibraryUseCase.upload', () => {
  it('imports a .glb as a file credit whose uid is the first 16 hex of its sha256', async () => {
    const bytes = glb();

    const out = okOf(await library().upload(bytes, credit()));

    expect(out.attribution).toMatchObject({
      source: 'file',
      uid: hash16(bytes),
      name: 'Oak table',
      license: 'other',
      licenseLabel: 'My own file',
    });
    expect(out.attribution.line).toBe('"Oak table" is the owner\'s own file.');
    expect(validateGlb(out.glb).json.meshes).toHaveLength(1);
    expect(out.report.triangles).toBe(1);
  });

  it('gives the same uid to the same bytes twice and another to other bytes', async () => {
    const lib = library();

    const a = okOf(await lib.upload(glb(), credit()));
    const b = okOf(await lib.upload(glb(), credit({ name: 'Other name' })));
    const c = okOf(await lib.upload(glb({ asset: { version: '2.0', generator: 'x' } }), credit()));

    expect(b.attribution.uid).toBe(a.attribution.uid);
    expect(c.attribution.uid).not.toBe(a.attribution.uid);
  });

  it('takes the licence, label and author from the credit', async () => {
    const out = okOf(
      await library().upload(glb(), credit({ license: 'by', author: 'Ana', licenseLabel: '' })),
    );

    expect(out.attribution).toMatchObject({
      author: 'Ana',
      license: 'by',
      licenseLabel: 'CC BY 4.0',
    });
    expect(out.attribution.line).toContain('by Ana is licensed under CC BY 4.0');
  });

  it('imports a zip of a .gltf with its files', async () => {
    const out = okOf(await library().upload(gltfZip(), credit()));

    expect(validateGlb(out.glb).json.meshes).toHaveLength(1);
  });

  it('imports a .gltf with everything embedded', async () => {
    const out = okOf(await library().upload(embedded(), credit()));

    expect(validateGlb(out.glb).json.meshes).toHaveLength(1);
  });

  it('refuses a bad credit as bad_request without using the rate limit', async () => {
    const lib = library();

    for (let i = 0; i < 20; i++) {
      const r = failOf(await lib.upload(glb(), credit({ confirmed: false })));
      expect([r.error.code, r.status]).toEqual(['bad_request', 400]);
    }

    expect(okOf(await lib.upload(glb(), credit()))).toHaveProperty('glb');
  });

  it('refuses bytes that are not a model as invalid_model 422', async () => {
    const r = failOf(await library().upload(new TextEncoder().encode('<html></html>'), credit()));

    expect([r.error.code, r.status]).toEqual(['invalid_model', 422]);
  });

  it('takes a Draco and WebP model: the browser decodes it, the server only checks and passes it on', async () => {
    const ext = ['EXT_texture_webp', 'KHR_draco_mesh_compression'];
    const r = okOf(
      await library().upload(glb({ extensionsUsed: ext, extensionsRequired: ext }), credit()),
    );

    expect(r.attribution.source).toBe('file');
    expect(r.glb.byteLength).toBeGreaterThan(0);
  });

  it('refuses KTX2 pictures and says what to export instead', async () => {
    const r = failOf(
      await library().upload(glb({ extensionsRequired: ['KHR_texture_basisu'] }), credit()),
    );

    expect(r.error.code).toBe('invalid_model');
    expect(r.error.message).toContain('KTX2 texture compression');
  });

  it('refuses the 13th upload in a minute as rate_limited 429', async () => {
    const lib = library();
    for (let i = 0; i < 12; i++) okOf(await lib.upload(glb(), credit()));

    const r = failOf(await lib.upload(glb(), credit()));

    expect([r.error.code, r.status]).toEqual(['rate_limited', 429]);
  });

  it('refuses more than the cap as too_big 413', async () => {
    const r = failOf(await library().upload(new Huge(4), credit()));

    expect([r.error.code, r.status]).toEqual(['too_big', 413]);
  });

  it('answers a bad credit before the size', async () => {
    const r = failOf(await library().upload(new Huge(4), credit({ name: '' })));

    expect(r.error.code).toBe('bad_request');
  });
});
