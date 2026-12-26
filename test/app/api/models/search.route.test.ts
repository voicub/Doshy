import { beforeEach, describe, expect, it } from 'vitest';
import { GET } from '@/app/api/models/search/route';
import { FakeModelSource, page } from '@test/features/models/data/model-source.fake';
import { makeModelHit } from '@test/features/models/domain/finder-hit.fixture';
import { CROSS_SITE, routeRequest } from '@test/app/api/route.harness';
import { bindLibrary } from './models-route.harness';

describe('GET /api/models/search?scope=home', () => {
  it.each([
    '/api/models/search?scope=home',
    '/api/models/search?scope=home&q=a',
    '/api/models/search?scope=home&filter=cars',
    '/api/models/search?scope=home&filter=sofas&lic=nc',
    '/api/models/search?scope=home&q=chair&source=bogus',
  ])('refuses %s with 400 bad_request', async (path) => {
    const res = await GET(routeRequest(path));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('bad_request');
  });

  describe('on scripted libraries', () => {
    let sketchfab: FakeModelSource;
    let polyhaven: FakeModelSource;
    beforeEach(() => {
      sketchfab = new FakeModelSource('sketchfab', true);
      polyhaven = new FakeModelSource('polyhaven');
      sketchfab.page = page([makeModelHit({ source: 'sketchfab', uid: 'a'.repeat(32) })]);
      polyhaven.page = page([makeModelHit({ source: 'polyhaven', uid: 'chair_01' })], 'p2');
      bindLibrary([sketchfab, polyhaven]);
    });

    it('answers the hits of one library with no-store', async () => {
      const res = await GET(routeRequest('/api/models/search?scope=home&q=chair&source=polyhaven'));

      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toMatchObject({
        next: 'p2',
        hits: [{ uid: 'chair_01', score: expect.any(Number) }],
        sources: [{ id: 'polyhaven' }],
      });
      expect(sketchfab.searches).toHaveLength(0);
    });

    it('merges every library for source=all', async () => {
      const res = await GET(routeRequest('/api/models/search?scope=home&q=chair&source=all'));

      const body = await res.json();
      expect(body.hits).toHaveLength(2);
      expect(body.sources.map((s: { id: string }) => s.id)).toEqual(['sketchfab', 'polyhaven']);
    });

    it('treats a request without source as Sketchfab, as older callers expect', async () => {
      const res = await GET(routeRequest('/api/models/search?scope=home&q=chair'));

      expect((await res.json()).sources.map((s: { id: string }) => s.id)).toEqual(['sketchfab']);
      expect(polyhaven.searches).toHaveLength(0);
    });

    it('replies a failing single library with its own status and code', async () => {
      sketchfab.throws = new Error('x');
      const res = await GET(routeRequest('/api/models/search?scope=home&q=chair&source=sketchfab'));
      expect(res.status).toBe(502);
      expect((await res.json()).error.code).toBe('upstream');
    });

    it('refuses a request from another site with 403 before asking anyone', async () => {
      const res = await GET(
        routeRequest('/api/models/search?scope=home&q=chair&source=all', { headers: CROSS_SITE }),
      );
      expect(res.status).toBe(403);
      expect(sketchfab.searches).toHaveLength(0);
    });
  });
});
