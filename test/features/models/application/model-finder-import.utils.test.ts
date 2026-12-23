import { beforeEach, describe, expect, it, vi } from 'vitest';
import { importModel } from '@/features/models/application/model-finder-import.utils';
import { ModelFinderError, finderProblem } from '@/features/models/domain/model-finder.errors';
import type { IModelFinderClient } from '@/features/models/domain/model-finder.model';
import { optimiseModelFile } from '@/features/models/domain/model-optimise.utils';
import { UID, makeAttribution, makeStats } from '@test/features/models/domain/finder-hit.fixture';

vi.mock('@/features/models/domain/model-optimise.utils', () => ({ optimiseModelFile: vi.fn() }));

const raw = new Uint8Array([1, 2, 3]).buffer;
const optimised = new Uint8Array([9]).buffer;
const before = makeStats({ triangles: 9000 });
const after = makeStats({ triangles: 4000 });

/** A fake client: records what it was asked and answers a three byte model. */
function fakeClient(): IModelFinderClient & { downloads: string[] } {
  const downloads: string[] = [];
  return {
    downloads,
    search: async () => ({ hits: [], next: null, canDownload: true }),
    download: async (uid) => {
      downloads.push(uid);
      return {
        buf: raw,
        attribution: makeAttribution(),
        report: { triangles: 1, materials: 1, textures: 0, bytes: 3 },
      };
    },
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

    const picked = await importModel(client, UID, 'light', (f, l) => steps.push([f, l]));

    expect(client.downloads).toEqual([UID]);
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
    client.download = async (uid, s) => {
      const out = await download(uid, s);
      ctl.abort();
      return out;
    };

    const err = await importModel(client, UID, 'standard', () => undefined, ctl.signal).catch(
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
    await expect(importModel(client, UID, 'high', () => undefined)).rejects.toMatchObject({
      code: 'needs_token',
      steps: ['one'],
    });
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
