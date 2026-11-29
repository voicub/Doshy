import { describe, expect, it } from 'vitest';
import { GET, PUT } from '@/app/api/db/dashboards/[id]/plan/route';
import { routeRequest, useRouteDatabase } from '@test/app/api/route.harness';

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe('/api/db/dashboards/[id]/plan', () => {
  useRouteDatabase();

  it('answers 404 for a plan that does not exist', async () => {
    const res = await GET(routeRequest('/api/db/dashboards/nope/plan'), ctx('nope'));
    expect(res.status).toBe(404);
  });

  it('refuses a cross-site save with 403', async () => {
    const res = await PUT(
      routeRequest('/api/db/dashboards/x/plan', {
        method: 'PUT',
        json: { plan: {}, baseRev: 0 },
        headers: { 'sec-fetch-site': 'cross-site' },
      }),
      ctx('x'),
    );
    expect(res.status).toBe(403);
  });
});
