import { describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/db/mobile/route';
import { MAX_MOBILE_BODY } from '@/features/mobile/domain/mobile-dashboards.constants';
import {
  CROSS_SITE,
  routeRequest,
  TEST_SCOPE,
  useRouteDatabase,
} from '@test/app/api/route.harness';

describe('/api/db/mobile', () => {
  useRouteDatabase();

  it('lists nothing on a fresh database', async () => {
    const res = await GET(routeRequest('/api/db/mobile'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ dashboards: [] });
  });

  it('creates a dashboard with 201 and lists it back', async () => {
    const made = await POST(
      routeRequest('/api/db/mobile', { json: { name: 'Hall', template: 'blank' } }),
    );
    expect(made.status).toBe(201);
    const { dashboard } = await made.json();
    expect(dashboard).toMatchObject({ name: 'Hall' });
    const listed = await (await GET(routeRequest('/api/db/mobile'))).json();
    expect(listed.dashboards.map((d: { id: string }) => d.id)).toEqual([dashboard.id]);
  });

  it('refuses a cross-site change with 403 before touching the database', async () => {
    const res = await POST(
      routeRequest('/api/db/mobile', { json: { name: 'x' }, headers: CROSS_SITE }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'forbidden' });
  });

  it('refuses a body that is not JSON with 415 and one that is too large with 413', async () => {
    const plain = await POST(
      routeRequest('/api/db/mobile', {
        method: 'POST',
        body: 'x',
        headers: { 'content-type': 'text/plain' },
      }),
    );
    expect(plain.status).toBe(415);
    const big = await POST(
      routeRequest('/api/db/mobile', { json: { name: 'x'.repeat(MAX_MOBILE_BODY) } }),
    );
    expect(big.status).toBe(413);
    expect(await big.json()).toMatchObject({ code: 'too_big' });
  });

  it('keeps a test header database apart from the shared one and refuses a malformed header with 400', async () => {
    await POST(routeRequest('/api/db/mobile', { json: { name: 'Scoped' }, headers: TEST_SCOPE }));
    expect(await (await GET(routeRequest('/api/db/mobile'))).json()).toEqual({ dashboards: [] });
    const bad = await GET(routeRequest('/api/db/mobile', { headers: { 'x-housey-test': '!' } }));
    expect(bad.status).toBe(400);
  });
});
