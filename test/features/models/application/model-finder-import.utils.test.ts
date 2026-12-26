import { decodeProblem } from '@/features/models/domain/model-loader.utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloadLabel,
  finishImport,
  hitRequest,
  importModel,
  pastedRequest,
} from '@/features/models/application/model-finder-import.utils';
import { ModelFinderError, finderProblem } from '@/features/models/domain/model-finder.errors';
import type { DownloadRequest } from '@/features/models/domain/model-source.model';
import type { IModelFinderClient } from '@/features/models/domain/model-finder.model';
import { MAX_RESOURCE_BYTES } from '@/features/models/domain/resources.constants';
import { optimiseModelFile } from '@/features/models/domain/model-optimise.utils';
import { UID, makeAttribution, makeStats } from '@test/features/models/domain/finder-hit.fixture';

vi.mock('@/features/models/domain/model-optimise.utils', () => ({ optimiseModelFile: vi.fn() }));

const raw = new Uint8Array([1, 2, 3]).buffer;
const optimised = new Uint8Array([9]).buffer;
const before = makeStats({ triangles: 9000 });
const after = makeStats({ triangles: 4000 });
const sketchfab: DownloadRequest = { source: 'sketchfab', uid: UID };

/** A fake client: records what it was asked and answers a three byte model. */
function fakeClient(): IModelFinderClient & { downloads: DownloadRequest[] } {
  const downloads: DownloadRequest[] = [];
  const answer = async () => ({
    buf: raw,
    attribution: makeAttribution(),
    report: { triangles: 1, materials: 1, textures: 0, bytes: 3 },
  });
  return {
    downloads,
    search: async () => ({ hits: [], next: null, canDownload: true, sources: [] }),
    status: async () => [],
    download: async (request) => {
      downloads.push(request);
      return answer();
    },
    upload: answer,
  };
}

beforeEach(() => {
  vi.mocked(optimiseModelFile).mockReset();
  vi.mocked(optimiseModelFile).mockImplementation(async (_buf, _detail, onStep) => {
    onStep?.(0.5, 'Simplifying');
    return { glb: optimised, before, after };
  });
});

describe('importModel', () => {
  it('downloads, optimises at the chosen detail and returns the picked model with its credit', async () => {
    const client = fakeClient();
    const steps: [number, string][] = [];

    const request: DownloadRequest = { source: 'sketchfab', uid: UID };
    const picked = await importModel(client, request, 'light', (f, l) => steps.push([f, l]));

    expect(client.downloads).toEqual([request]);
    expect(optimiseModelFile).toHaveBeenCalledWith(raw, 'light', expect.any(Function));
    expect(picked).toEqual({ glb: optimised, attribution: makeAttribution(), before, after });
    expect(steps[0]).toEqual([0.05, 'Downloading from Sketchfab']);
    expect(steps[1][1]).toBe('Simplifying');
    expect(steps[1][0]).toBeCloseTo(0.65); // half way through the preparation, after the download share
  });

  it('stops with the browser abort when cancelled during the download', async () => {
    const ctl = new AbortController();
    const client = fakeClient();
    const download = client.download;
    client.download = async (request, s) => {
      const out = await download(request, s);
      ctl.abort();
      return out;
    };

    const err = await importModel(client, sketchfab, 'standard', () => undefined, ctl.signal).catch(
      (e) => e,
    );

    expect(err.name).toBe('AbortError');
    expect(optimiseModelFile).not.toHaveBeenCalled();
  });

  it('passes a refusal of the server on untouched', async () => {
    const client = fakeClient();
    client.download = async () => {
      throw new ModelFinderError('needs_token', 'Add a token.', ['one']);
    };
    await expect(importModel(client, sketchfab, 'high', () => undefined)).rejects.toMatchObject({
      code: 'needs_token',
      steps: ['one'],
    });
  });
});

describe('finishImport', () => {
  const got = {
    buf: raw,
    attribution: makeAttribution(),
    report: { triangles: 1, materials: 1, textures: 0, bytes: 3 },
  };
  const bytes = (n: number) => ({ byteLength: n }) as ArrayBuffer;

  it('returns the optimised model with the credit of the download', async () => {
    const picked = await finishImport(got, 'standard', () => undefined);

    expect(picked).toEqual({ glb: optimised, attribution: got.attribution, before, after });
  });

  it('refuses a result over the size a model may keep and names the size', async () => {
    vi.mocked(optimiseModelFile).mockResolvedValue({
      glb: bytes(MAX_RESOURCE_BYTES + 3 * 1024 * 1024),
      before,
      after,
    });

    const err = await finishImport(got, 'standard', () => undefined).catch((e) => e);

    expect(err).toBeInstanceOf(ModelFinderError);
    expect(err.code).toBe('too_big');
    expect(err.message).toContain('this model is 28 MB');
  });

  it('keeps a result of exactly the largest size', async () => {
    vi.mocked(optimiseModelFile).mockResolvedValue({
      glb: bytes(MAX_RESOURCE_BYTES),
      before,
      after,
    });

    await expect(finishImport(got, 'standard', () => undefined)).resolves.toMatchObject({ before });
  });

  it('says a memory failure of the optimiser is too big, not damaged', async () => {
    vi.mocked(optimiseModelFile).mockRejectedValue(new Error('Array buffer allocation failed'));

    const err = await finishImport(got, 'high', () => undefined).catch((e) => e);

    expect(err).toMatchObject({ code: 'too_big' });
    expect(err.message).toContain('needs more memory');
  });

  it('says any other optimiser failure is an invalid model with the raw text as detail', async () => {
    vi.mocked(optimiseModelFile).mockRejectedValue(new Error('bad accessor 7'));

    const err = await finishImport(got, 'high', () => undefined).catch((e) => e);

    expect(err).toMatchObject({ code: 'invalid_model', detail: 'bad accessor 7' });
  });

  it('shows the loader own sentence as it is when a compressed model could not be decoded, and for KTX2', async () => {
    const sentence = decodeProblem('Failed to fetch /draco/draco_decoder.wasm');
    vi.mocked(optimiseModelFile).mockRejectedValue(new Error(sentence));

    const err = await finishImport(got, 'high', () => undefined).catch((e) => e);

    expect(err).toMatchObject({ code: 'invalid_model', message: sentence });
    expect(err.message).toContain(
      'could not be decoded: Failed to fetch /draco/draco_decoder.wasm',
    );
    vi.mocked(optimiseModelFile).mockRejectedValue(
      new Error(
        'This model uses KTX2 texture compression, which this app cannot read. Export it again.',
      ),
    );
    const ktx2 = await finishImport(got, 'high', () => undefined).catch((e) => e);
    expect(ktx2.message).toContain('KTX2 texture compression');
  });

  it('passes an abort of the optimiser through untouched', async () => {
    const abort = new DOMException('stopped', 'AbortError');
    vi.mocked(optimiseModelFile).mockRejectedValue(abort);

    await expect(finishImport(got, 'high', () => undefined)).rejects.toBe(abort);
  });

  it('rejects at once with the abort when the signal is already aborted', async () => {
    const ctl = new AbortController();
    ctl.abort();

    const err = await finishImport(got, 'high', () => undefined, ctl.signal).catch((e) => e);

    expect(err.name).toBe('AbortError');
    expect(optimiseModelFile).not.toHaveBeenCalled();
  });
});

describe('download requests', () => {
  it('names the library in the progress label', () => {
    expect(downloadLabel({ source: 'polyhaven', uid: 'chair' })).toBe(
      'Downloading from Poly Haven',
    );
    expect(downloadLabel({ source: 'url', url: 'https://x.test/a.glb', credit: {} as never })).toBe(
      'Downloading from the link',
    );
  });

  it('asks for a result by library and id', () => {
    expect(hitRequest({ source: 'polypizza', uid: 'abc' })).toEqual({
      source: 'polypizza',
      uid: 'abc',
    });
    expect(hitRequest({ source: 'url', uid: 'x' })).toBeNull();
    expect(hitRequest({ source: 'file', uid: 'abcdef0123456789' })).toBeNull();
  });

  it('reads a pasted Sketchfab link, a page of another library, and nothing else', () => {
    expect(pastedRequest(`https://sketchfab.com/3d-models/sofa-${UID}`)).toEqual(sketchfab);
    expect(pastedRequest('https://polyhaven.com/a/wooden_stool')).toEqual({
      source: 'polyhaven',
      uid: 'wooden_stool',
    });
    expect(pastedRequest('oak table')).toBeNull();
  });
});

describe('finderProblem', () => {
  it('keeps a ModelFinderError and wraps anything else in a plain sentence with the raw text as detail', () => {
    const known = new ModelFinderError('offline', 'No server.');
    expect(finderProblem(known, 'x')).toBe(known);

    const wrapped = finderProblem(new Error('boom'), 'That model could not be read.');
    expect(wrapped).toMatchObject({
      code: 'upstream',
      message: 'That model could not be read.',
      detail: 'boom',
    });
  });
});
