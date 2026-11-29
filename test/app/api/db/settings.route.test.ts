import { describe, expect, it } from 'vitest';
import { GET as getInfo } from '@/app/api/db/info/route';
import { GET, PUT } from '@/app/api/db/settings/route';
import { CROSS_SITE, routeRequest, useRouteDatabase } from '@test/app/api/route-harness';

describe('/api/db/settings and /api/db/info', () => {
  useRouteDatabase();

  it('saves settings, reads them back and counts them in the info', async () => {
    const saved = await PUT(
      routeRequest('/api/db/settings', { method: 'PUT', json: { settings: { 'ui.test': 1 } } }),
    );
    expect(saved.status).toBe(200);
    const read = await (await GET(routeRequest('/api/db/settings'))).json();
    expect(read.settings['ui.test']).toMatchObject({ value: 1 });
    const info = await (await getInfo(routeRequest('/api/db/info'))).json();
    expect(info.settings).toBe(1);
  });

  it('refuses a body without settings with 400 and a cross-site change with 403', async () => {
    const bad = await PUT(routeRequest('/api/db/settings', { method: 'PUT', json: { nope: 1 } }));
    expect(bad.status).toBe(400);
    const cross = await PUT(
      routeRequest('/api/db/settings', {
        method: 'PUT',
        json: { settings: {} },
        headers: CROSS_SITE,
      }),
    );
    expect(cross.status).toBe(403);
  });

  it('refuses a settings body above 1 MB with 413', async () => {
    const big = await PUT(
      routeRequest('/api/db/settings', {
        method: 'PUT',
        json: { settings: { a: 'x'.repeat(1024 * 1024) } },
      }),
    );
    expect(big.status).toBe(413);
  });
});
