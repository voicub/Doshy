import { describe, expect, it } from 'vitest';
import { KhronosSource } from '@/features/models/data/sources/khronos.source';
import { KHRONOS_INDEX } from '@/features/models/domain/khronos-index.constants';
import { fail } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk } from '@/features/models/domain/model-library.model';
import type { SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import { FakeSafeFetch } from '@test/features/models/data/safe-fetch.fake';
import { glb } from '@test/features/models/domain/model-files.fixture';

const signal = new AbortController().signal;
const query = (over: Partial<SourceQuery> = {}): SourceQuery => ({
  text: '',
  license: 'all',
  maxTriangles: 100_000,
  pbr: false,
  ...over,
});
const page = (r: unknown) => r as SourcePage;
const failure = (r: unknown) => r as Failure;
const RAW = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';
const source = (safe = new FakeSafeFetch()) => new KhronosSource(safe);
const names = (r: unknown) => page(r).hits.map((h) => h.uid);

describe('the Khronos table', () => {
  it('lists only CC0 and CC BY models with a credit, once each, with safe names', () => {
    expect(new Set(KHRONOS_INDEX.map((e) => e.name)).size).toBe(KHRONOS_INDEX.length);
    for (const e of KHRONOS_INDEX) {
      expect(e.name).toMatch(/^[A-Za-z0-9_-]{1,60}$/);
      expect(['cc0', 'by']).toContain(e.license);
      expect(e.author.length).toBeGreaterThan(0);
      expect(e.tags.length).toBeGreaterThan(0);
    }
  });

  it('keeps out the models whose licence is not CC0 or CC BY and the test models', () => {
    const all = KHRONOS_INDEX.map((e) => e.name);
    for (const out of ['DamagedHelmet', 'Duck', 'BrainStem', 'PlaysetLightTest', 'ChronographWatch', 'Box', 'Triangle'])
      expect(all).not.toContain(out);
  });
});

describe('KhronosSource', () => {
  it('describes itself: keyless CC0 and CC BY, always ready', () => {
    const s = source();
    expect([s.id, s.needsKey, s.licenses, s.isReady()]).toEqual(['khronos', false, ['cc0', 'by'], true]);
  });

  it('maps an entry to a hit with its README credit and licence', async () => {
    const r = page(await source().search(query({ text: 'sheen chair' })));
    expect(r.hits).toEqual([
      {
        source: 'khronos',
        uid: 'SheenChair',
        name: 'Sheen Chair',
        author: 'Eric Chadwick',
        authorUrl: '',
        license: { slug: 'cc0', label: 'CC0 1.0' },
        faces: null,
        glbBytes: null,
        thumb: `/api/models/thumb?source=khronos&u=${encodeURIComponent(`${RAW}/SheenChair/screenshot/screenshot.jpg`)}`,
        url: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/SheenChair',
        tags: ['chair', 'seat', 'furniture'],
        likes: null,
        views: null,
        published: '',
        textures: null,
        textureMax: null,
      },
    ]);
    expect(r.next).toBeNull();
  });

  it('labels CC BY models and points at the png screenshot of the one that has no jpg', async () => {
    const r = page(await source().search(query({ text: 'punctual' })));
    expect(r.hits[0].license).toEqual({ slug: 'by', label: 'CC BY 4.0' });
    expect(r.hits[0].thumb).toContain(encodeURIComponent('/LightsPunctualLamp/screenshot/screenshot.png'));
  });

  it('needs every typed word to match the name, label or tags', async () => {
    const s = source();
    expect(names(await s.search(query({ text: 'lamp light' }))).length).toBeGreaterThan(1);
    expect(names(await s.search(query({ text: 'lamp zebra' })))).toEqual([]);
    expect(names(await s.search(query({ text: 'SOFA' })))).toContain('GlamVelvetSofa');
  });

  it('maps a chip to any of its terms and finds nothing for a chip it has no words for', async () => {
    const s = source();
    const sofas = names(await s.search(query({ filter: 'sofas' })));
    expect(sofas).toEqual(expect.arrayContaining(['GlamVelvetSofa', 'SheenWoodLeatherSofa']));
    expect(sofas).not.toContain('SheenChair');
    expect(page(await s.search(query({ filter: 'doors' })))).toEqual({ hits: [], next: null, hidden: 0 });
  });

  it('typed words win over a chip', async () => {
    expect(names(await source().search(query({ text: 'avocado', filter: 'sofas' })))).toEqual(['Avocado']);
  });

  it('shows only CC0 when asked for CC0', async () => {
    const r = page(await source().search(query({ license: 'cc0', text: 'lamp' })));
    expect(r.hits.every((h) => h.license.slug === 'cc0')).toBe(true);
    expect(names(r)).toEqual(['Lantern']);
  });

  it('pages 24 at a time with an offset cursor', async () => {
    const s = source();
    const p1 = page(await s.search(query()));
    expect(p1.hits).toHaveLength(24);
    expect(p1.next).toBe('24');
    const p2 = page(await s.search(query({ cursor: p1.next ?? '' })));
    expect(p2.hits).toHaveLength(KHRONOS_INDEX.length - 24);
    expect(p2.next).toBeNull();
    expect(names(p2)).not.toContain(names(p1)[0]);
    expect(page(await s.search(query({ cursor: 'x1' }))).hits).toHaveLength(24);
  });

  describe('download', () => {
    const url = `${RAW}/WaterBottle/glTF-Binary/WaterBottle.glb`;

    it('fetches the binary glTF from the allowed host and credits it', async () => {
      const safe = new FakeSafeFetch().bytes(url, glb());
      const r = (await source(safe).download('WaterBottle', signal)) as ImportOk;
      expect(safe.calls[0].options).toMatchObject({ hosts: ['raw.githubusercontent.com'], maxBytes: 100 * 1024 * 1024 });
      expect(r.attribution).toMatchObject({
        source: 'khronos',
        uid: 'WaterBottle',
        name: 'Water Bottle',
        author: 'Microsoft',
        license: 'cc0',
        sourceUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/WaterBottle',
      });
      expect(r.attribution.line).toContain('Provided by the Khronos Group.');
    });

    it('uses the CC BY link for a CC BY model', async () => {
      const safe = new FakeSafeFetch().bytes(`${RAW}/Fox/glTF-Binary/Fox.glb`, glb());
      const r = (await source(safe).download('Fox', signal)) as ImportOk;
      expect(r.attribution).toMatchObject({ license: 'by', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' });
      expect(r.attribution.author).toBe('PixelMannen, tomkranis, @AsoboStudio and @scurest');
    });

    it('refuses names that are not in the table or not plain names, without a request', async () => {
      const safe = new FakeSafeFetch();
      for (const uid of ['Duck', '../Duck', 'Water Bottle', '', 'A'.repeat(61)])
        expect(failure(await source(safe).download(uid, signal)).error.code).toBe('no_match');
      expect(safe.calls).toHaveLength(0);
    });

    it('refuses a Draco file and a page of HTML', async () => {
      const draco = glb({ extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'] });
      let safe = new FakeSafeFetch().bytes(url, draco);
      expect(failure(await source(safe).download('WaterBottle', signal)).error.code).toBe('invalid_model');
      safe = new FakeSafeFetch().bytes(url, new TextEncoder().encode('<html>404</html>'));
      expect(failure(await source(safe).download('WaterBottle', signal)).error.code).toBe('invalid_model');
    });

    it('passes a failed download on', async () => {
      const safe = new FakeSafeFetch().failure(url, fail('offline', 'Cannot connect.'));
      expect(failure(await source(safe).download('WaterBottle', signal)).error.code).toBe('offline');
    });
  });

  describe('thumb', () => {
    const shot = `${RAW}/Avocado/screenshot/screenshot.jpg`;

    it('fetches a screenshot with image types and a small cap', async () => {
      const safe = new FakeSafeFetch().bytes(shot, new Uint8Array([9]), 'image/jpeg');
      expect(await source(safe).thumb(shot, signal)).toEqual({ bytes: new Uint8Array([9]), mime: 'image/jpeg' });
      expect(safe.calls[0].options).toMatchObject({ hosts: ['raw.githubusercontent.com'], types: ['image/'], maxBytes: 512 * 1024 });
    });

    it('refuses any other address', async () => {
      const safe = new FakeSafeFetch();
      for (const u of ['https://evil.example/screenshot.jpg', `${RAW}/../x/screenshot/screenshot.jpg`, `${RAW}/Avocado/glTF-Binary/Avocado.glb`])
        expect(failure(await source(safe).thumb(u, signal)).error.code).toBe('bad_request');
      expect(safe.calls).toHaveLength(0);
    });
  });
});
