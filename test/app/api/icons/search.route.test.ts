import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/icons/search/route';
import { CROSS_SITE, routeRequest } from '@test/app/api/route-harness';

describe('GET /api/icons/search', () => {
  it('asks for at least two letters with 400 and no-store', async () => {
    const res = await GET(routeRequest('/api/icons/search?q=a'));
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('refuses a request from another site with 403', async () => {
    const res = await GET(routeRequest('/api/icons/search?q=lamp', { headers: CROSS_SITE }));
    expect(res.status).toBe(403);
  });
});
