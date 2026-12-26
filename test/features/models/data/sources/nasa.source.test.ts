import { describe, expect, it } from 'vitest';
import { NasaSource } from '@/features/models/data/sources/nasa.source';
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

const TREE = 'https://api.github.com/repos/nasa/NASA-3D-Resources/git/trees/master?recursive=1';
const RAW = 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master';
const MB = 1024 * 1024;
const blob = (path: string, size: number) => ({ path, mode: '100644', type: 'blob', sha: 'a'.repeat(40), size });
const tree = (entries: unknown[], truncated = false) => ({ sha: 'b'.repeat(40), tree: entries, truncated });

const CURIOSITY = '3D Models/Curiosity Rover/Curiosity_Rover.glb';
const DISH = '3D Models/70-meter Dish/70 meter dish.glb';
const REAL = tree([
  { path: '3D Models', type: 'tree', size: 0 },
  blob(CURIOSITY, 3 * MB),
  blob('3D Models/Curiosity Rover/Curiosity Rover.png', 40_000),
  blob('3D Models/Curiosity Rover/a-huge-photo.jpg', 5 * MB),
  blob(DISH, 2_216_584),
  blob('3D Models/70-meter Dish/70 meter dish.fbx', 9 * MB),
  blob('3D Models/Mars Orbiter/Orbiter.glb', 61 * MB),
  blob('3D Models/Moon/Moon (Lunar), Phase.glb', 96 * 1024),
  blob('3D Models/Moon/Moon (Lunar), Phase.jpeg', 900_000),
  blob('3D Models/Moon/zero.glb', 0),
  blob('Other/Outside.glb', 100),
  blob('3D Models/Evil/../Escape.glb', 100),
  blob(`3D Models/Long/${'x'.repeat(200)}.glb`, 100),
  blob('3D Models/Ctl/bad\u0007name.glb', 100),
  { path: '3D Models/Folder.glb', type: 'tree', size: 0 },
]);

const source = (safe: FakeSafeFetch) => new NasaSource(safe);
const names = (r: unknown) => page(r).hits.map((h) => h.name);

describe('NasaSource', () => {
  it('describes itself: keyless public domain, always ready', () => {
    const s = source(new FakeSafeFetch());
    expect([s.id, s.needsKey, s.licenses, s.isReady()]).toEqual(['nasa', false, ['pd'], true]);
  });

  it('lists only usable .glb files under 3D Models, sorted by name, with their picture, and honest hits', async () => {
    const safe = new FakeSafeFetch().json(TREE, REAL);
    const r = page(await source(safe).search(query({ text: 'rover' }), signal));
    expect(r.hits).toEqual([
      {
        source: 'nasa',
        uid: CURIOSITY,
        name: 'Curiosity Rover',
        author: 'NASA',
        authorUrl: 'https://www.nasa.gov',
        license: { slug: 'pd', label: 'Public domain (NASA)' },
        faces: null,
        glbBytes: 3 * MB,
        thumb: `/api/models/thumb?source=nasa&u=${encodeURIComponent(`${RAW}/3D%20Models/Curiosity%20Rover/Curiosity%20Rover.png`)}`,
        url: 'https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/Curiosity%20Rover',
        tags: ['curiosity', 'rover'],
        likes: null,
        views: null,
        published: '',
        textures: null,
        textureMax: null,
      },
    ]);
    expect(safe.calls[0].options).toMatchObject({
      hosts: ['api.github.com', 'raw.githubusercontent.com'],
      headers: { accept: 'application/vnd.github+json' },
    });
    const all = page(await source(new FakeSafeFetch().json(TREE, REAL)).search(query({ text: ' ' }), signal));
    expect(names(all)).toEqual(['70 meter dish', 'Curiosity Rover', 'Moon (Lunar), Phase']);
    expect(all.hits.find((h) => h.name === 'Moon (Lunar), Phase')?.glbBytes).toBe(96 * 1024);
  });

  it('matches every typed word anywhere in the path, ignoring case', async () => {
    const s = source(new FakeSafeFetch().json(TREE, REAL));
    expect(names(await s.search(query({ text: 'DISH meter' }), signal))).toEqual(['70 meter dish']);
    expect(names(await s.search(query({ text: 'rover dish' }), signal))).toEqual([]);
  });

  it('finds nothing for a chip without typed words and asks GitHub for nothing', async () => {
    const safe = new FakeSafeFetch().json(TREE, REAL);
    expect(page(await source(safe).search(query({ filter: 'sofas' }), signal))).toEqual({ hits: [], next: null, hidden: 0 });
    expect(safe.calls).toHaveLength(0);
  });

  it('pages 24 at a time with an offset cursor', async () => {
    const many = tree(Array.from({ length: 30 }, (_, i) => blob(`3D Models/F${i}/Model ${String(i).padStart(2, '0')}.glb`, 1000)));
    const s = source(new FakeSafeFetch().json(TREE, many));
    const p1 = page(await s.search(query({ text: 'model' }), signal));
    expect([p1.hits.length, p1.next]).toEqual([24, '24']);
    const p2 = page(await s.search(query({ text: 'model', cursor: p1.next ?? '' }), signal));
    expect([p2.hits.length, p2.next]).toEqual([6, null]);
    expect(names(p2)[0]).toBe('Model 24');
  });

  describe('the index', () => {
    it('is fetched once and kept for a day', async () => {
      const safe = new FakeSafeFetch().json(TREE, REAL);
      const s = source(safe);
      await s.search(query({ text: 'rover' }), signal);
      await s.search(query({ text: 'moon' }), signal);
      await s.download(CURIOSITY, signal);
      expect(safe.urls().filter((u) => u === TREE)).toHaveLength(1);
    });

    it('is shared by searches that arrive together', async () => {
      const safe = new FakeSafeFetch().json(TREE, REAL);
      const s = source(safe);
      await Promise.all([s.search(query({ text: 'rover' }), signal), s.search(query({ text: 'moon' }), signal)]);
      expect(safe.calls).toHaveLength(1);
    });

    it('is not kept after a failed fetch', async () => {
      const safe = new FakeSafeFetch().failure(TREE, fail('offline', 'No.'));
      const s = source(safe);
      expect(failure(await s.search(query({ text: 'rover' }), signal)).error.code).toBe('offline');
      safe.json(TREE, REAL);
      expect(names(await s.search(query({ text: 'rover' }), signal))).toEqual(['Curiosity Rover']);
      expect(safe.calls).toHaveLength(2);
    });

    it('says so when GitHub has used up its hour', async () => {
      const safe = new FakeSafeFetch().failure(TREE, fail('not_allowed', 'Refused.'));
      expect(failure(await source(safe).search(query({ text: 'rover' }), signal)).error.code).toBe('rate_limited');
    });

    it('refuses an answer that is not JSON', async () => {
      const safe = new FakeSafeFetch().bytes(TREE, new TextEncoder().encode('nope'));
      expect(failure(await source(safe).search(query({ text: 'rover' }), signal)).error.code).toBe('upstream');
    });
  });

  describe('download', () => {
    const url = `${RAW}/3D%20Models/Curiosity%20Rover/Curiosity_Rover.glb`;

    it('fetches the raw file of a listed path and credits NASA', async () => {
      const safe = new FakeSafeFetch().json(TREE, REAL).bytes(url, glb());
      const r = (await source(safe).download(CURIOSITY, signal)) as ImportOk;
      expect(safe.calls[1].url).toBe(url);
      expect(safe.calls[1].options).toMatchObject({
        hosts: ['api.github.com', 'raw.githubusercontent.com'],
        maxBytes: 100 * MB,
      });
      expect(r.attribution).toMatchObject({
        source: 'nasa',
        uid: CURIOSITY,
        name: 'Curiosity Rover',
        author: 'NASA',
        license: 'pd',
        licenseLabel: 'Public domain (NASA)',
        licenseUrl: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
      });
      expect(r.attribution.line).toContain('Provided by NASA 3D Resources.');
    });

    it('encodes every path segment, commas and parentheses included', async () => {
      const path = '3D Models/Moon/Moon (Lunar), Phase.glb';
      const safe = new FakeSafeFetch().json(TREE, REAL).bytes(/Moon/, glb());
      await source(safe).download(path, signal);
      expect(safe.calls[1].url).toBe(`${RAW}/3D%20Models/Moon/Moon%20(Lunar)%2C%20Phase.glb`);
    });

    it('only fetches files the index lists', async () => {
      const safe = new FakeSafeFetch().json(TREE, REAL);
      const s = source(safe);
      for (const uid of ['3D Models/Mars Orbiter/Orbiter.glb', '3D Models/Nothing/Here.glb'])
        expect(failure(await s.download(uid, signal)).error.code).toBe('no_match');
      expect(safe.calls.filter((c) => c.url.startsWith(RAW))).toHaveLength(0);
    });

    it('refuses ids that are not paths under 3D Models, before any request', async () => {
      const safe = new FakeSafeFetch();
      const s = source(safe);
      for (const uid of ['Other/Outside.glb', '3D Models/../x.glb', '3D Models/a.fbx', '3D Models/bad\u0007.glb', '', `3D Models/${'x'.repeat(200)}.glb`])
        expect(failure(await s.download(uid, signal)).error.code).toBe('bad_request');
      expect(safe.calls).toHaveLength(0);
    });

    it('leaves a compressed model out of later searches and counts it as hidden', async () => {
      const draco = glb({ extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'] });
      const s = source(new FakeSafeFetch().json(TREE, REAL).bytes(url, draco));
      expect(page(await s.search(query({ text: 'rover' }), signal)).hits).toHaveLength(1);
      expect(failure(await s.download(CURIOSITY, signal)).error.code).toBe('invalid_model');
      expect(page(await s.search(query({ text: 'rover' }), signal))).toEqual({ hits: [], next: null, hidden: 1 });
    });

    it('refuses a Draco file and an FBX', async () => {
      const draco = glb({ extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'] });
      let safe = new FakeSafeFetch().json(TREE, REAL).bytes(url, draco);
      expect(failure(await source(safe).download(CURIOSITY, signal)).error.code).toBe('invalid_model');
      safe = new FakeSafeFetch().json(TREE, REAL).bytes(url, new TextEncoder().encode('Kaydara FBX Binary  \0'));
      expect(failure(await source(safe).download(CURIOSITY, signal)).error.code).toBe('invalid_model');
    });

    it('passes a failed download on', async () => {
      const safe = new FakeSafeFetch().json(TREE, REAL).failure(url, fail('too_big', 'Too big.'));
      expect(failure(await source(safe).download(CURIOSITY, signal)).error.code).toBe('too_big');
    });
  });

  describe('thumb', () => {
    const pic = `${RAW}/3D%20Models/Moon/Moon.jpeg`;

    it('fetches a picture of the repository with image types and a 1 MB cap', async () => {
      const safe = new FakeSafeFetch().bytes(pic, new Uint8Array([7]), 'image/jpeg');
      expect(await source(safe).thumb(pic, signal)).toEqual({ bytes: new Uint8Array([7]), mime: 'image/jpeg' });
      expect(safe.calls[0].options).toMatchObject({ types: ['image/'], maxBytes: MB });
    });

    it('refuses any other address', async () => {
      const safe = new FakeSafeFetch();
      for (const u of [
        'https://evil.example/3D%20Models/a.png',
        `${RAW}/3D%20Models/../x.png`,
        `${RAW}/3D%20Models/%2e%2e/x.png`,
        `${RAW}/README.png`,
        `${RAW}/3D%20Models/a.glb`,
        `${pic}?x=1`,
      ])
        expect(failure(await source(safe).thumb(u, signal)).error.code).toBe('bad_request');
      expect(safe.calls).toHaveLength(0);
    });
  });
});
