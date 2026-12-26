import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/models/status/route';
import { FakeModelSource } from '@test/features/models/data/model-source.fake';
import { CROSS_SITE, routeRequest } from '@test/app/api/route.harness';
import { bindLibrary } from './models-route.harness';

describe('GET /api/models/status', () => {
  it('replies which libraries are ready, never a key', async () => {
    const sketchfab = new FakeModelSource('sketchfab', true);
    const polypizza = new FakeModelSource('polypizza', true);
    polypizza.ready = false;
    bindLibrary([sketchfab, polypizza, new FakeModelSource('polyhaven')]);

    const res = await GET(routeRequest('/api/models/status'));

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body).toEqual({
      tokenConfigured: true,
      sources: [
        { id: 'sketchfab', ready: true },
        { id: 'polyhaven', ready: true },
        { id: 'polypizza', ready: false },
      ],
    });
    for (const s of body.sources) expect(Object.keys(s)).toEqual(['id', 'ready']);
  });

  it('refuses a request from another site with 403', async () => {
    bindLibrary([new FakeModelSource('sketchfab', true)]);
    const res = await GET(routeRequest('/api/models/status', { headers: CROSS_SITE }));
    expect(res.status).toBe(403);
  });
});
