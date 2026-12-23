import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/models/search/route';
import { routeRequest } from '@test/app/api/route.harness';

describe('GET /api/models/search?scope=home', () => {
  it.each([
    '/api/models/search?scope=home',
    '/api/models/search?scope=home&q=a',
    '/api/models/search?scope=home&filter=cars',
    '/api/models/search?scope=home&filter=sofas&lic=nc',
  ])('refuses %s with 400 bad_request', async (path) => {
    const res = await GET(routeRequest(path));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('bad_request');
  });
});
