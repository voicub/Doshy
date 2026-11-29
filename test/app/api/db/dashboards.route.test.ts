import { describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/db/dashboards/route';
import { POST as postResource } from '@/app/api/db/resources/route';
import { CROSS_SITE, routeRequest, useRouteDatabase } from '@test/app/api/route.harness';

describe('/api/db/dashboards and /api/db/resources', () => {
  useRouteDatabase();

  it('answers an empty 304 to a poll whose ETag still matches', async () => {
    const first = await GET(routeRequest('/api/db/dashboards'));
    const etag = first.headers.get('etag');
    expect(etag).toBeTruthy();
    const again = await GET(
      routeRequest('/api/db/dashboards', { headers: { 'if-none-match': etag! } }),
    );
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
  });

  it('refuses a cross-site plan creation with 403 and a non-JSON one with 415', async () => {
    const body = { name: 'Home' };
    expect(
      (await POST(routeRequest('/api/db/dashboards', { json: body, headers: CROSS_SITE }))).status,
    ).toBe(403);
    const plain = routeRequest('/api/db/dashboards', {
      method: 'POST',
      body: '{}',
      headers: { 'content-type': 'text/plain' },
    });
    expect((await POST(plain)).status).toBe(415);
  });

  it('refuses an upload of an unknown type with 415', async () => {
    const req = routeRequest('/api/db/resources?id=a&kind=model', {
      method: 'POST',
      body: 'x',
      headers: { 'content-type': 'text/html' },
    });
    expect((await postResource(req)).status).toBe(415);
  });
});
