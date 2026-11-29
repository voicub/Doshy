import { describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/sky/iss/route';

const request = (headers: Record<string, string> = {}) =>
  new Request('http://doshy.local/api/sky/iss', { headers });

describe('GET /api/sky/iss', () => {
  it('answers the switched off shape with 200 and no-store when external data is off', async () => {
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '0');
    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ disabled: true });
  });

  it('refuses a request from another site with 403 and the plain sentence', async () => {
    const res = await GET(request({ 'sec-fetch-site': 'cross-site' }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'forbidden' });
  });
});
