import { describe, expect, it } from 'vitest';
import { gltfZipToGlb, readZip, validateGlb } from '@/features/models/domain/glb.utils';
import { crc32, storedZip } from '@/features/models/domain/model-file-zip.utils';
import { enc, gltfDoc, PNG, TRIANGLE } from './model-files.fixture';

const blobBytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const ascii = (s: string) => new TextEncoder().encode(s);

describe('crc32', () => {
  it('matches the known check value of 123456789', () => {
    expect(crc32(ascii('123456789'))).toBe(0xcbf43926);
  });

  it('is zero for no bytes', () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('gives the same value when the bytes arrive in chunks', () => {
    const all = ascii('123456789');

    const chunked = crc32(all.subarray(4), crc32(all.subarray(0, 4)));

    expect(chunked).toBe(0xcbf43926);
  });
});

describe('storedZip', () => {
  it('is read back byte for byte by the server reader, with a UTF-8 name and an empty entry', async () => {
    const entries = [
      { name: 'model.gltf', data: new Blob([enc(gltfDoc())]) },
      { name: 'textures/caf\u00e9.png', data: new Blob([PNG]) },
      { name: 'empty.bin', data: new Blob([]) },
    ];

    const zip = await blobBytes(await storedZip(entries));
    const read = readZip(zip);

    expect([...read.keys()]).toEqual(['model.gltf', 'textures/caf\u00e9.png', 'empty.bin']);
    expect(read.get('textures/caf\u00e9.png')).toEqual(PNG);
    expect(read.get('empty.bin')).toEqual(new Uint8Array(0));
    expect(read.get('model.gltf')).toEqual(enc(gltfDoc()));
  });

  it('builds a zip that gltfZipToGlb turns into a valid glb', async () => {
    const doc = gltfDoc({ images: [{ uri: 'a.png' }] });
    const zip = await storedZip([
      { name: 'model.gltf', data: new Blob([enc(doc)]) },
      { name: 'scene.bin', data: new Blob([TRIANGLE]) },
      { name: 'a.png', data: new Blob([PNG]) },
    ]);

    const glb = gltfZipToGlb(readZip(await blobBytes(zip)));

    expect(validateGlb(glb).json.meshes).toHaveLength(1);
  });

  it('rejects with the reason of a signal that is already aborted', async () => {
    const controller = new AbortController();
    controller.abort(new Error('stop'));

    await expect(
      storedZip([{ name: 'a.bin', data: new Blob([TRIANGLE]) }], controller.signal),
    ).rejects.toThrow('stop');
  });
});
