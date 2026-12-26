import { describe, expect, it } from 'vitest';
import { SketchfabSource } from '@/features/models/data/sources/sketchfab.source';
import { fail } from '@/features/models/domain/model-library.errors';
import type { SourceQuery } from '@/features/models/domain/model-source.model';
import { FakeSketchfab, sfHit } from './sketchfab.fake';

const query = (over: Partial<SourceQuery> = {}): SourceQuery => ({
  text: 'sofa',
  license: 'all',
  maxTriangles: 50000,
  pbr: false,
  ...over,
});
const signal = new AbortController().signal;

describe('SketchfabSource', () => {
  it('describes itself and is ready only with a token', () => {
    const gw = new FakeSketchfab();
    const s = new SketchfabSource(gw);
    expect([s.id, s.needsKey, s.licenses]).toEqual(['sketchfab', true, ['cc0', 'by', 'by-sa']]);
    expect(s.isReady()).toBe(false);
    gw.token = true;
    expect(s.isReady()).toBe(true);
  });

  it('passes the query to the gateway as a home search and maps hits unchanged', async () => {
    const gw = new FakeSketchfab();
    gw.reply = { hits: [sfHit()], next: 'https://api.sketchfab.com/next', canDownload: false };
    const r = await new SketchfabSource(gw).search(
      query({ text: '', filter: 'doors', license: 'cc0', cursor: 'c1', pbr: true }),
      signal,
    );
    expect(gw.searched[0]).toEqual({
      q: '',
      scope: 'home',
      filter: 'doors',
      license: 'cc0',
      maxTriangles: 50000,
      pbr: true,
      cursor: 'c1',
    });
    expect(r).toEqual({
      hits: [{ ...sfHit(), source: 'sketchfab' }],
      next: 'https://api.sketchfab.com/next',
      hidden: 0,
    });
  });

  it('searches without a token', async () => {
    const gw = new FakeSketchfab();
    gw.reply = { hits: [sfHit()], next: null, canDownload: false };
    const r = await new SketchfabSource(gw).search(query(), signal);
    expect('hits' in r && r.hits).toHaveLength(1);
  });

  it('returns the gateway refusal as it is', async () => {
    const gw = new FakeSketchfab();
    gw.reply = fail('rate_limited', 'Slow down.');
    expect(await new SketchfabSource(gw).search(query(), signal)).toEqual(gw.reply);
  });

  it('downloads through the gateway, success and failure alike', async () => {
    const gw = new FakeSketchfab();
    gw.result = fail('needs_token', 'Needs a token.');
    const s = new SketchfabSource(gw);
    expect(await s.download('u1')).toBe(gw.result);
    expect(gw.downloaded).toEqual(['u1']);
  });
});
