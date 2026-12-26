import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PickedFile } from '@/core/utils/picked-files.utils';
import {
  importPickedFiles,
  localUpload,
} from '@/features/models/application/model-local-import.utils';
import { readZip } from '@/features/models/domain/glb.utils';
import { MAX_LOCAL_BYTES } from '@/features/models/domain/model-file.utils';
import { ModelFinderError } from '@/features/models/domain/model-finder.errors';
import type { IModelFinderClient } from '@/features/models/domain/model-finder.model';
import { emptyFileCredit } from '@/features/models/domain/model-file-credit.utils';
import { optimiseModelFile } from '@/features/models/domain/model-optimise.utils';
import {
  enc,
  glb,
  gltfDoc,
  gltfZip,
  PNG,
  TRIANGLE,
} from '@test/features/models/domain/model-files.fixture';
import { makeAttribution, makeStats } from '@test/features/models/domain/finder-hit.fixture';

vi.mock('@/features/models/domain/model-optimise.utils', () => ({ optimiseModelFile: vi.fn() }));

const picked = (name: string, data: Uint8Array | string, path = name): PickedFile => ({
  file: new File([typeof data === 'string' ? data : new Uint8Array(data)], name), // a copy typed as a plain ArrayBuffer view, which File accepts
  path,
});
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
const run = (files: PickedFile[], signal?: AbortSignal) => localUpload(files, signal);
const refusal = (files: PickedFile[]) => run(files).catch((e: unknown) => e);

describe('localUpload', () => {
  it('passes a .glb through as the same file', async () => {
    const f = picked('a.glb', glb());

    const out = await run([f]);

    expect(out.blob).toBe(f.file);
    expect(out.name).toBe('a.glb');
  });

  it('passes a .zip through as the same file', async () => {
    const f = picked('pack.zip', gltfZip());

    const out = await run([f]);

    expect(out.blob).toBe(f.file);
  });

  it('passes a .gltf with no external files through as it is', async () => {
    const doc = gltfDoc({
      buffers: [{ byteLength: 36, uri: 'data:application/octet-stream;base64,AAAA' }],
      images: [],
    });
    const f = picked('a.gltf', enc(doc));

    const out = await run([f]);

    expect(out.blob).toBe(f.file);
  });

  it('packs a .gltf chosen with its .bin and picture into one zip', async () => {
    const doc = gltfDoc({ images: [{ uri: 'a.png' }] });
    const files = [
      picked('scene.gltf', enc(doc)),
      picked('scene.bin', TRIANGLE),
      picked('a.png', PNG),
    ];

    const out = await run(files);

    expect(out.name).toBe('scene.gltf');
    const entries = readZip(await bytesOf(out.blob));
    expect([...entries.keys()]).toEqual(['model.gltf', 'scene.bin', 'a.png']);
    expect(entries.get('scene.bin')).toEqual(TRIANGLE);
    expect(entries.get('a.png')).toEqual(PNG);
  });

  it('packs a dropped folder keeping the path of the pictures', async () => {
    const files = [
      picked('scene.gltf', enc(gltfDoc()), 'house/scene.gltf'),
      picked('scene.bin', TRIANGLE, 'house/scene.bin'),
      picked('a.png', PNG, 'house/textures/a.png'),
      picked('.DS_Store', 'x', 'house/.DS_Store'),
    ];

    const out = await run(files);

    const entries = readZip(await bytesOf(out.blob));
    expect([...entries.keys()]).toEqual(['model.gltf', 'scene.bin', 'textures/a.png']);
  });

  it('says plainly which companion file was not chosen', async () => {
    const err = await refusal([
      picked('scene.gltf', enc(gltfDoc())),
      picked('scene.bin', TRIANGLE),
    ]);

    expect(err).toBeInstanceOf(ModelFinderError);
    expect(err).toMatchObject({ code: 'invalid_model' });
    expect((err as Error).message).toContain('not chosen: a.png');
  });

  it('refuses a .glb that does not start with the magic', async () => {
    const err = await refusal([picked('a.glb', '<html>not a model</html>')]);

    expect(err).toMatchObject({ code: 'invalid_model' });
    expect((err as Error).message).toContain('not a real .glb');
  });

  it('refuses a .gltf whose text is damaged', async () => {
    const err = await refusal([picked('a.gltf', '{"asset": ')]);

    expect(err).toMatchObject({ code: 'invalid_model' });
    expect((err as Error).message).toContain('damaged');
  });

  it('refuses a .gltf that points outside itself', async () => {
    const doc = gltfDoc({ buffers: [{ byteLength: 36, uri: '../x.bin' }] });

    const err = await refusal([picked('a.gltf', enc(doc)), picked('x.bin', TRIANGLE)]);

    expect((err as Error).message).toContain('outside itself');
  });

  it('refuses a file over the cap as too_big without reading it', async () => {
    const f = picked('huge.glb', glb());
    Object.defineProperty(f.file, 'size', { value: MAX_LOCAL_BYTES + 1 });

    const err = await refusal([f]);

    expect(err).toBeInstanceOf(ModelFinderError);
    expect(err).toMatchObject({ code: 'too_big' });
  });

  it('refuses companions that are together over the cap as too_big', async () => {
    const bin = picked('scene.bin', TRIANGLE);
    const png = picked('a.png', PNG);
    Object.defineProperty(bin.file, 'size', { value: MAX_LOCAL_BYTES });
    Object.defineProperty(png.file, 'size', { value: 1 });

    const err = await refusal([picked('scene.gltf', enc(gltfDoc())), bin, png]);

    expect(err).toMatchObject({ code: 'too_big' });
  });

  it('names the extension of a file type it does not read', async () => {
    const err = await refusal([picked('chair.fbx', 'Kaydara')]);

    expect(err).toMatchObject({ code: 'invalid_model' });
    expect((err as Error).message).toContain('.fbx');
  });

  it('refuses an empty choice', async () => {
    expect(await refusal([])).toMatchObject({ code: 'invalid_model' });
  });

  it('rejects when the signal is already aborted while packing a gltf', async () => {
    const ctl = new AbortController();
    ctl.abort(new Error('stop'));
    const files = [
      picked('scene.gltf', enc(gltfDoc())),
      picked('scene.bin', TRIANGLE),
      picked('a.png', PNG, 'textures/a.png'),
    ];

    await expect(run(files, ctl.signal)).rejects.toThrow('stop');
  });
});

describe('importPickedFiles', () => {
  const raw = new Uint8Array([1, 2, 3]).buffer;
  const optimised = new Uint8Array([9]).buffer;
  const before = makeStats({ triangles: 9000 });
  const after = makeStats({ triangles: 4000 });
  const own = { ...emptyFileCredit('Oak table'), confirmed: true };
  const attribution = makeAttribution({ source: 'file', name: 'Oak table' });

  function fakeClient() {
    const calls: { blob: Blob; credit: unknown }[] = [];
    const client: IModelFinderClient = {
      search: async () => ({ hits: [], next: null, canDownload: true, sources: [] }),
      status: async () => [],
      download: async () => ({
        buf: raw,
        attribution,
        report: { triangles: 1, materials: 1, textures: 0, bytes: 3 },
      }),
      upload: async (blob, credit) => {
        calls.push({ blob, credit });
        return {
          buf: raw,
          attribution,
          report: { triangles: 1, materials: 1, textures: 0, bytes: 3 },
        };
      },
    };
    return { client, calls };
  }

  beforeEach(() => {
    vi.mocked(optimiseModelFile).mockReset();
    vi.mocked(optimiseModelFile).mockImplementation(async (_buf, _detail, onStep) => {
      onStep?.(0.5, 'Simplifying');
      onStep?.(1, 'Done');
      return { glb: optimised, before, after };
    });
  });

  it('sends the file with its credit, optimises, and returns the same shape as a download', async () => {
    const { client, calls } = fakeClient();
    const f = picked('a.glb', glb());

    const result = await importPickedFiles(client, [f], own, 'light', () => undefined);

    expect(calls).toEqual([{ blob: f.file, credit: own }]);
    expect(optimiseModelFile).toHaveBeenCalledWith(raw, 'light', expect.any(Function));
    expect(Object.keys(result).sort()).toEqual(['after', 'attribution', 'before', 'glb']);
    expect(result).toEqual({ glb: optimised, attribution, before, after });
  });

  it('reports progress from low to 1 and never backwards', async () => {
    const { client } = fakeClient();
    const fractions: number[] = [];

    await importPickedFiles(client, [picked('a.glb', glb())], own, 'standard', (f) =>
      fractions.push(f),
    );

    expect(fractions[0]).toBeLessThan(0.1);
    expect(fractions.at(-1)).toBe(1);
    expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
  });

  it('rejects with AbortError and calls nothing after when aborted while sending', async () => {
    const { client } = fakeClient();
    const ctl = new AbortController();
    const upload = client.upload;
    client.upload = async (blob, credit, signal) => {
      const out = await upload(blob, credit, signal);
      ctl.abort();
      return out;
    };

    const err = await importPickedFiles(
      client,
      [picked('a.glb', glb())],
      own,
      'standard',
      () => undefined,
      ctl.signal,
    ).catch((e: unknown) => e);

    expect((err as Error).name).toBe('AbortError');
    expect(optimiseModelFile).not.toHaveBeenCalled();
  });

  it('does not contact the server when the files are refused', async () => {
    const { client, calls } = fakeClient();

    await expect(
      importPickedFiles(client, [picked('a.fbx', 'x')], own, 'standard', () => undefined),
    ).rejects.toBeInstanceOf(ModelFinderError);

    expect(calls).toEqual([]);
  });
});
