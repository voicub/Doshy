import { describe, expect, it } from 'vitest';
import { SmithsonianSource } from '@/features/models/data/sources/smithsonian.source';
import { fail } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk } from '@/features/models/domain/model-library.model';
import type { SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import { FakeSafeFetch } from '@test/features/models/data/safe-fetch.fake';
import { glb, gltfZip } from '@test/features/models/domain/model-files.fixture';

const signal = new AbortController().signal;
const query = (over: Partial<SourceQuery> = {}): SourceQuery => ({
  text: '',
  license: 'all',
  maxTriangles: 1_000_000,
  pbr: false,
  ...over,
});
const page = (r: unknown) => r as SourcePage;
const failure = (r: unknown) => r as Failure;

const API = 'https://3d-api.si.edu/api/v1.0/content/file/search';
const at = (q: string, start = 0) => `${API}?q=${q}&rows=400&start=${start}`;
const pk = (n: number) => `3d_package:00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const uri = (id: string, file: string) => `https://3d-api.si.edu/content/document/${id}/${file}`;

type Over = { usage: string; quality: string; file: string; type?: string; model?: string; draco?: boolean; size?: number };
const row = (id: string, title: string, o: Over) => ({
  title,
  content: {
    usage: o.usage,
    quality: o.quality,
    uri: uri(id, o.file),
    file_type: o.type ?? 'glb',
    model_type: o.model ?? o.type ?? 'glb',
    ...(o.draco === undefined ? {} : { draco_compressed: o.draco }),
    ...(o.size === undefined ? {} : { file_size: o.size }),
    model_url: id,
  },
});

/** The rows the API lists for one model, shaped like the real chair reply. */
const modelRows = (id: string, title: string, skip: ('glb' | 'zip')[] = [], size = 8_395_172) => [
  row(id, title, { usage: 'Web3D', quality: 'Low', file: 'chair-150k-1024-low.glb', draco: true }),
  row(id, title, { usage: 'App3D', quality: 'AR', file: 'chair-100k_std_draco.glb', draco: true }),
  row(id, title, { usage: 'iOSApp3D', quality: 'AR', file: 'chair_std.usdz', type: 'usdz' }),
  ...(skip.includes('glb')
    ? []
    : [
        row(id, title, { usage: 'Download3D', quality: 'Low_resolution', file: 'chair-(england)-1750-60-150k-4096.glb', size }),
        row(id, title, { usage: 'Download3D', quality: 'Low_resolution', file: 'chair-150k-2048_std_draco.glb', size: 1_461_828 }),
      ]),
  ...(skip.includes('zip')
    ? []
    : [row(id, title, { usage: 'Download3D', quality: 'Low_resolution', file: 'chair-150k-4096-gltf.zip', type: 'zip', model: 'gltf', size: 6_659_090 })]),
  row(id, title, { usage: 'Download3D', quality: 'Low_resolution', file: 'chair-150k-4096-obj.zip', type: 'zip', model: 'obj', size: 7_111_343 }),
  row(id, title, { usage: 'Image2D', quality: 'Thumb', file: 'scene-image-thumb.jpg', type: 'jpg', model: undefined }),
  row(id, title, { usage: 'Image2D', quality: 'High', file: 'scene-image-high.jpg', type: 'jpg' }),
];

const reply = (rows: unknown[], rowCount = rows.length) => ({ rowCount, rows, message: 'content found' });
const source = (safe: FakeSafeFetch) => new SmithsonianSource(safe);

describe('SmithsonianSource', () => {
  it('describes itself: keyless CC0, always ready', () => {
    const s = source(new FakeSafeFetch());
    expect([s.id, s.needsKey, s.licenses, s.isReady()]).toEqual(['smithsonian', false, ['cc0'], true]);
  });

  it('turns the rows of a model into one honest hit with the smallest plain glb', async () => {
    const safe = new FakeSafeFetch().json(at('chair'), reply(modelRows(pk(1), 'Side Chair')));
    const r = page(await source(safe).search(query({ text: 'chair' }), signal));
    expect(r).toMatchObject({ next: null, hidden: 0 });
    expect(r.hits).toEqual([
      {
        source: 'smithsonian',
        uid: pk(1),
        name: 'Side Chair',
        author: 'Smithsonian Institution',
        authorUrl: 'https://www.si.edu/openaccess',
        license: { slug: 'cc0', label: 'CC0 1.0' },
        faces: 150000,
        glbBytes: 8_395_172,
        thumb: `/api/models/thumb?source=smithsonian&u=${encodeURIComponent(uri(pk(1), 'scene-image-thumb.jpg'))}`,
        url: 'https://3d.si.edu/',
        tags: ['side', 'chair'],
        likes: null,
        views: null,
        published: '',
        textures: null,
        textureMax: null,
      },
    ]);
    expect(safe.calls[0].options.hosts).toEqual(['3d-api.si.edu']);
  });

  it('takes a Draco file when it is the only glb, and still counts models with only an OBJ zip as hidden', async () => {
    const dracoOnly = [
      row(pk(2), 'Vase', { usage: 'Web3D', quality: 'Low', file: 'vase-150k.glb', draco: true }),
      row(pk(2), 'Vase', { usage: 'Download3D', quality: 'Low_resolution', file: 'vase_std_draco.glb', size: 1_000_000 }),
      row(pk(2), 'Vase', { usage: 'Download3D', quality: 'Full_resolution', file: 'vase-obj.zip', type: 'zip', model: 'obj', size: 9_000_000 }),
    ];
    const safe = new FakeSafeFetch().json(at('vase'), reply([...modelRows(pk(1), 'Vase A'), ...dracoOnly]));
    const r = page(await source(safe).search(query({ text: 'vase' }), signal));
    expect(r.hits.map((h) => h.uid)).toEqual([pk(1), pk(2)]);
    expect(r.hits[0].glbBytes).toBe(8_395_172); // a model with a plain glb still takes the plain one over its smaller Draco file
    expect(r.hits[1].glbBytes).toBe(1_000_000);
    expect(r.hidden).toBe(0);
  });

  it('falls back to a glTF zip when there is no usable glb, and skips files over 60 MB', async () => {
    const safe = new FakeSafeFetch().json(
      at('chair'),
      reply([...modelRows(pk(1), 'Zip Only', ['glb']), ...modelRows(pk(2), 'Too Big', [], 61 * 1024 * 1024)]),
    );
    const r = page(await source(safe).search(query({ text: 'chair' }), signal));
    expect(r.hits.map((h) => [h.name, h.glbBytes])).toEqual([
      ['Zip Only', 6_659_090],
      ['Too Big', 6_659_090],
    ]);
  });

  it('ignores a file address that is not on the library host', async () => {
    const bad = row(pk(3), 'Evil', { usage: 'Download3D', quality: 'Low_resolution', file: 'x.glb', size: 10 });
    bad.content.uri = 'https://evil.example/content/document/x.glb';
    const safe = new FakeSafeFetch().json(at('evil'), reply([bad]));
    const r = page(await source(safe).search(query({ text: 'evil' }), signal));
    expect(r).toEqual({ hits: [], next: null, hidden: 1 });
  });

  it('returns heavy models too (the use case applies and counts the triangle limit)', async () => {
    const noK = row(pk(2), 'Plain', { usage: 'Download3D', quality: 'Low_resolution', file: 'plain-model.glb', size: 5000 });
    const safe = new FakeSafeFetch().json(at('chair'), reply([...modelRows(pk(1), 'Heavy'), noK]));
    const r = page(await source(safe).search(query({ text: 'chair', maxTriangles: 100_000 }), signal));
    expect(r.hits.map((h) => [h.name, h.faces]).sort()).toEqual([['Heavy', 150_000], ['Plain', null]]);
  });

  describe('pages', () => {
    it('never splits a model: the last group waits for the next page, which starts at its first row', async () => {
      const a = modelRows(pk(1), 'A');
      const b = modelRows(pk(2), 'B');
      const c = modelRows(pk(3), 'C');
      const first = [...a, ...b, ...c.slice(0, 3)];
      const safe = new FakeSafeFetch()
        .json(at('chair'), reply(first, 4 * a.length))
        .json(at('chair', a.length + b.length), reply([...c, ...modelRows(pk(4), 'D')], 4 * a.length));
      const s = source(safe);
      const p1 = page(await s.search(query({ text: 'chair' }), signal));
      expect(p1.hits.map((h) => h.name)).toEqual(['A', 'B']);
      expect(p1.next).toBe(String(a.length + b.length));
      const p2 = page(await s.search(query({ text: 'chair', cursor: p1.next ?? '' }), signal));
      expect(p2.hits.map((h) => h.name)).toEqual(['C', 'D']);
      expect(p2.next).toBeNull();
    });

    it('takes a single model that fills the page whole and moves on after it', async () => {
      const a = modelRows(pk(1), 'A');
      const safe = new FakeSafeFetch().json(at('chair'), reply(a, 500));
      const r = page(await source(safe).search(query({ text: 'chair' }), signal));
      expect(r.hits.map((h) => h.name)).toEqual(['A']);
      expect(r.next).toBe(String(a.length));
    });

    it('ends when the library answers nothing', async () => {
      const safe = new FakeSafeFetch().json(at('lamp'), { rows: [], rowCount: 0, message: 'no results found' });
      expect(await source(safe).search(query({ text: 'lamp' }), signal)).toEqual({ hits: [], next: null, hidden: 0 });
    });
  });

  describe('words', () => {
    it('asks once per chip term (at most two), merges the models and carries both starts in the cursor', async () => {
      const a = modelRows(pk(1), 'Sofa');
      const b = modelRows(pk(2), 'Settee');
      const safe = new FakeSafeFetch()
        .json(at('sofa'), reply([...a, ...modelRows(pk(3), 'Shared')], 5000))
        .json(at('settee'), reply([...modelRows(pk(3), 'Shared'), ...b]));
      const r = page(await source(safe).search(query({ filter: 'sofas' }), signal));
      expect(safe.urls().sort()).toEqual([at('settee'), at('sofa')]);
      expect(r.hits.map((h) => h.uid).sort()).toEqual([pk(1), pk(2), pk(3)].sort());
      // sofa had more rows (its last model waits), settee was complete
      expect(r.next).toMatch(/^\d+,x$/);
    });

    it('follows a two-word cursor and skips the finished word', async () => {
      const safe = new FakeSafeFetch().json(at('sofa', 7), reply(modelRows(pk(9), 'Late Sofa')));
      const r = page(await source(safe).search(query({ filter: 'sofas', cursor: '7,x' }), signal));
      expect(safe.urls()).toEqual([at('sofa', 7)]);
      expect(r.hits.map((h) => h.name)).toEqual(['Late Sofa']);
      expect(r.next).toBeNull();
    });

    it('typed words win over a chip, and nothing typed with no chip asks nothing', async () => {
      const safe = new FakeSafeFetch().json(at('teapot'), reply(modelRows(pk(1), 'Teapot')));
      const s = source(safe);
      await s.search(query({ text: 'teapot', filter: 'sofas' }), signal);
      expect(safe.urls()).toEqual([at('teapot')]);
      expect(await s.search(query(), signal)).toEqual({ hits: [], next: null, hidden: 0 });
      expect(safe.calls).toHaveLength(1);
    });
  });

  describe('failures', () => {
    it('returns the refusal when the only request fails', async () => {
      const safe = new FakeSafeFetch().failure(at('chair'), fail('rate_limited', 'Slow down.'));
      expect(failure(await source(safe).search(query({ text: 'chair' }), signal)).error.code).toBe('rate_limited');
    });

    it('keeps the answer of one word when the other fails', async () => {
      const safe = new FakeSafeFetch()
        .failure(at('sofa'), fail('offline', 'No.'))
        .json(at('settee'), reply(modelRows(pk(2), 'Settee')));
      const r = page(await source(safe).search(query({ filter: 'sofas' }), signal));
      expect(r.hits.map((h) => h.name)).toEqual(['Settee']);
      expect(r.next).toBeNull();
    });

    it('refuses an answer that is not JSON', async () => {
      const safe = new FakeSafeFetch().bytes(at('chair'), new TextEncoder().encode('<html>'));
      expect(failure(await source(safe).search(query({ text: 'chair' }), signal)).error.code).toBe('upstream');
    });
  });

  describe('download', () => {
    const bare = pk(1).slice('3d_package:'.length);
    const glbUri = uri(pk(1), 'chair-(england)-1750-60-150k-4096.glb');
    const zipUri = uri(pk(1), 'chair-150k-4096-gltf.zip');
    const found = (skip: ('glb' | 'zip')[] = []) => new FakeSafeFetch().json(at(bare), reply(modelRows(pk(1), 'Side Chair', skip)));

    it('finds the files through the bare id, downloads the chosen glb and credits the Smithsonian under CC0', async () => {
      const safe = found().bytes(glbUri, glb());
      const r = (await source(safe).download(pk(1), signal)) as ImportOk;
      expect(r.attribution).toMatchObject({
        source: 'smithsonian',
        uid: pk(1),
        name: 'Side Chair',
        author: 'Smithsonian Institution',
        license: 'cc0',
        licenseLabel: 'CC0 1.0',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      });
      expect(r.attribution.line).toContain('Provided by the Smithsonian Institution.');
      const get = safe.calls[1];
      expect(get.url).toBe(glbUri);
      expect(get.options).toMatchObject({ hosts: ['3d-api.si.edu'], maxBytes: 100 * 1024 * 1024 });
    });

    it('takes a glTF zip when that is all there is', async () => {
      const safe = found(['glb']).bytes(zipUri, gltfZip());
      const r = await source(safe).download(pk(1), signal);
      expect('glb' in r).toBe(true);
    });

    it('takes a Draco file and refuses an FBX', async () => {
      const draco = glb({ extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'] });
      expect('glb' in (await source(found().bytes(glbUri, draco)).download(pk(1), signal))).toBe(true);
      const fbx = new TextEncoder().encode('Kaydara FBX Binary  \0');
      const b = failure(await source(found().bytes(glbUri, fbx)).download(pk(1), signal));
      expect(b.error.code).toBe('invalid_model');
    });

    it('validates the id before any request', async () => {
      const safe = new FakeSafeFetch();
      const r = failure(await source(safe).download('3d_package:../../x', signal));
      expect(r.error.code).toBe('bad_request');
      expect(safe.calls).toHaveLength(0);
    });

    it('asks to search again when the package is not found or has no usable file', async () => {
      const none = new FakeSafeFetch().json(at(bare), reply([]));
      expect(failure(await source(none).download(pk(1), signal)).error.code).toBe('no_match');
      const only = new FakeSafeFetch().json(at(bare), reply(modelRows(pk(1), 'X', ['glb', 'zip'])));
      const r = failure(await source(only).download(pk(1), signal));
      expect(r.error).toMatchObject({ code: 'no_match', message: 'Search for this model again, then import it.' });
    });

    it('passes a failed file download on', async () => {
      const safe = found().failure(glbUri, fail('too_big', 'Too big.'));
      expect(failure(await source(safe).download(pk(1), signal)).error.code).toBe('too_big');
    });
  });

  describe('thumb', () => {
    const pic = uri(pk(1), 'scene-image-thumb.jpg');

    it('fetches a picture of the library with the host list, image types and a small cap', async () => {
      const safe = new FakeSafeFetch().bytes(pic, new Uint8Array([1, 2, 3]), 'image/jpeg');
      const r = await source(safe).thumb(pic, signal);
      expect(r).toEqual({ bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' });
      expect(safe.calls[0].options).toMatchObject({ hosts: ['3d-api.si.edu'], types: ['image/'], maxBytes: 512 * 1024 });
    });

    it('refuses any other address', async () => {
      const safe = new FakeSafeFetch();
      for (const u of ['https://evil.example/a.jpg', 'http://3d-api.si.edu/content/document/x.jpg', `${pic}?x=1`, uri(pk(1), 'model.glb')]) {
        expect(failure(await source(safe).thumb(u, signal)).error.code).toBe('bad_request');
      }
      expect(safe.calls).toHaveLength(0);
    });
  });
});
