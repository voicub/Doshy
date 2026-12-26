import { beforeEach, describe, expect, it } from 'vitest';
import { POST } from '@/app/api/models/import/route';
import { FakeModelSource } from '@test/features/models/data/model-source.fake';
import { makeHit } from '@test/features/models/domain/finder-hit.fixture';
import { makeImportOk } from '@test/features/models/domain/model-library.fixture';
import { CROSS_SITE, routeRequest, useRouteDatabase } from '@test/app/api/route.harness';
import { bindLibrary } from './models-route.harness';

const body = { source: 'polyhaven', uid: 'chair_01' };

describe('POST /api/models/import', () => {
  useRouteDatabase();
  let polyhaven: FakeModelSource;
  beforeEach(() => {
    polyhaven = new FakeModelSource('polyhaven');
    polyhaven.downloadReply = makeImportOk(makeHit());
    bindLibrary([polyhaven]);
  });

  it('replies the model bytes with the attribution and report in x-housey-model', async () => {
    const res = await POST(routeRequest('/api/models/import', { json: body }));

    expect(res.status).toBe(200);
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const meta = JSON.parse(
      Buffer.from(res.headers.get('x-housey-model') ?? '', 'base64').toString('utf8'),
    );
    expect(meta).toMatchObject({ attribution: { license: 'cc0' }, report: { triangles: 1 } });
  });

  it('refuses a body that is not JSON with 415', async () => {
    const res = await POST(
      routeRequest('/api/models/import', {
        method: 'POST',
        body: 'uid',
        headers: { 'content-type': 'text/plain' },
      }),
    );
    expect(res.status).toBe(415);
  });

  it('refuses a body over 16 KB with 413', async () => {
    const res = await POST(
      routeRequest('/api/models/import', { json: { ...body, pad: 'x'.repeat(17 * 1024) } }),
    );
    expect(res.status).toBe(413);
  });

  it('refuses bad JSON with 400', async () => {
    const res = await POST(
      routeRequest('/api/models/import', {
        method: 'POST',
        body: '{nope',
        headers: { 'content-type': 'application/json' },
      }),
    );
    expect(res.status).toBe(400);
  });

  it('refuses a body that asks for nothing with 400 bad_request', async () => {
    const res = await POST(routeRequest('/api/models/import', { json: { source: 'polyhaven' } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('bad_request');
  });

  it('answers 429 once the bucket of 6 downloads is empty', async () => {
    for (let i = 0; i < 6; i++) await POST(routeRequest('/api/models/import', { json: body }));

    const res = await POST(routeRequest('/api/models/import', { json: body }));

    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe('rate_limited');
    expect(polyhaven.downloads).toHaveLength(6);
  });

  it('refuses a request from another site with 403', async () => {
    const res = await POST(routeRequest('/api/models/import', { json: body, headers: CROSS_SITE }));
    expect(res.status).toBe(403);
    expect(polyhaven.downloads).toHaveLength(0);
  });
});
