import { describe, expect, it } from 'vitest';
import { LinkSource } from '@/features/models/data/sources/link.source';
import { fail } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk } from '@/features/models/domain/model-library.model';
import type { LinkCredit } from '@/features/models/domain/model-source.model';
import { glb, gltfZip } from '@test/features/models/domain/model-files.fixture';
import { FakeSafeFetch } from '@test/features/models/data/safe-fetch.fake';
import { FakeSourceEnv } from '@test/features/models/data/source-env.fake';

const URL_ = 'https://files.example.com/chair.glb';
const credit = (over: Partial<LinkCredit> = {}): LinkCredit => ({
  name: 'Garden chair',
  author: 'Jane Doe',
  authorUrl: 'https://jane.example.com',
  license: 'by',
  licenseLabel: '',
  confirmed: true,
  ...over,
});
const signal = () => new AbortController().signal;

function setup(links = true) {
  const safe = new FakeSafeFetch();
  const env = new FakeSourceEnv({}, links);
  return { safe, env, source: new LinkSource(safe, env) };
}
const ok = (r: ImportOk | Failure): ImportOk => {
  if ('error' in r) throw new Error(r.error.message);
  return r;
};
const failed = (r: ImportOk | Failure): Failure => {
  if (!('error' in r)) throw new Error('expected a failure');
  return r;
};

describe('LinkSource', () => {
  it('describes itself and follows the links switch', () => {
    const { source, env } = setup();
    expect([source.id, source.label, source.needsKey]).toEqual(['url', 'From a link', false]);
    expect(source.licenses).toEqual(['cc0', 'by', 'by-sa', 'pd', 'other']);
    expect(source.isReady()).toBe(true);
    env.links = false;
    expect(source.isReady()).toBe(false);
  });

  it('has nothing to search', async () => {
    const { source } = setup();
    expect(await source.search()).toEqual({ hits: [], next: null, hidden: 0 });
  });

  it('refuses a plain download, which carries no credit', async () => {
    const { source, safe } = setup();
    const r = failed(await source.download());
    expect(r.error.code).toBe('bad_request');
    expect(safe.calls).toEqual([]);
  });

  it('imports a .glb with the owner credit in the attribution, and asks for any public host', async () => {
    const { source, safe } = setup();
    safe.bytes(URL_, glb());
    const out = ok(await source.downloadLink(URL_, credit(), signal()));
    expect(out.attribution).toMatchObject({
      source: 'url',
      uid: URL_,
      name: 'Garden chair',
      author: 'Jane Doe',
      authorUrl: 'https://jane.example.com/',
      license: 'by',
      licenseLabel: 'CC BY 4.0',
      sourceUrl: URL_,
    });
    expect(out.attribution.line).toContain('Garden chair');
    expect(out.attribution.line).toContain('Jane Doe');
    expect(out.attribution.line).toContain('files.example.com');
    expect(out.report.triangles).toBe(1);
    expect(safe.calls).toHaveLength(1);
    const o = safe.calls[0].options;
    expect('hosts' in o).toBe(false);
    expect(o).toMatchObject({ maxBytes: 100 * 1024 * 1024, timeoutMs: 60_000, maxRedirects: 3 });
    expect(o.signal).toBeDefined();
  });

  it('imports a zip of a .gltf', async () => {
    const { source, safe } = setup();
    const url = 'https://files.example.com/chair.zip';
    safe.bytes(url, gltfZip());
    const out = ok(await source.downloadLink(url, credit({ license: 'cc0' }), signal()));
    expect(out.attribution.license).toBe('cc0');
    expect(out.glb.length).toBeGreaterThan(0);
  });

  it('writes the owner own licence words when the licence is other', async () => {
    const { source, safe } = setup();
    safe.bytes(URL_, glb());
    const out = ok(
      await source.downloadLink(URL_, credit({ license: 'other', licenseLabel: 'Standard Royalty Free' }), signal()),
    );
    expect(out.attribution).toMatchObject({ license: 'other', licenseLabel: 'Standard Royalty Free', licenseUrl: '' });
  });

  it('refuses an FBX as an invalid model', async () => {
    const { source, safe } = setup();
    const url = 'https://files.example.com/chair.zip';
    safe.bytes(url, new TextEncoder().encode('Kaydara FBX Binary  \u0000 and more bytes'));
    const r = failed(await source.downloadLink(url, credit(), signal()));
    expect(r.error.code).toBe('invalid_model');
    expect(r.status).toBe(422);
  });

  it('refuses when the box is not ticked, before any download', async () => {
    const { source, safe } = setup();
    safe.bytes(URL_, glb());
    const r = failed(await source.downloadLink(URL_, credit({ confirmed: false }), signal()));
    expect(r.error.code).toBe('bad_request');
    expect(r.error.message).toBe('Tick the box to say you may use this file.');
    expect(safe.calls).toEqual([]);
  });

  it('refuses a bad credit or link before any download', async () => {
    const { source, safe } = setup();
    expect(failed(await source.downloadLink(URL_, credit({ author: '' }), signal())).error.code).toBe('bad_request');
    expect(failed(await source.downloadLink('http://files.example.com/a.glb', credit(), signal())).error.code).toBe(
      'bad_request',
    );
    expect(safe.calls).toEqual([]);
  });

  it('refuses when links are turned off', async () => {
    const { source, safe } = setup(false);
    safe.bytes(URL_, glb());
    const r = failed(await source.downloadLink(URL_, credit(), signal()));
    expect(r.error).toEqual({ code: 'not_allowed', message: 'Links are turned off on this server.' });
    expect(safe.calls).toEqual([]);
  });

  it('passes on a failure of the download as it is', async () => {
    const { source, safe } = setup();
    const f = fail('too_big', 'That file is bigger than this server allows.');
    safe.failure(URL_, f);
    expect(await source.downloadLink(URL_, credit(), signal())).toBe(f);
  });
});
