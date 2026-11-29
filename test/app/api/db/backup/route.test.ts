import { describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/db/backup/route';
import {
  CROSS_SITE,
  routeRequest,
  TEST_SCOPE,
  useRouteDatabase,
} from '@test/app/api/route-harness';

const upload = (headers: Record<string, string>, body: BodyInit = 'x') =>
  routeRequest('/api/db/backup', { method: 'POST', body, headers });

describe('/api/db/backup', () => {
  useRouteDatabase();

  it('downloads the database as a SQLite file', async () => {
    const res = await GET(routeRequest('/api/db/backup'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/vnd.sqlite3');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="doshy-\d{4}-\d{2}-\d{2}\.db"$/,
    );
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe('SQLite format 3');
  });

  it('refuses an upload of another site (403), another type (415) and a test database (400)', async () => {
    const type = { 'content-type': 'application/octet-stream' };
    expect((await POST(upload({ ...type, ...CROSS_SITE }))).status).toBe(403);
    expect((await POST(upload({ 'content-type': 'text/plain' }))).status).toBe(415);
    expect((await POST(upload({ ...type, ...TEST_SCOPE }))).status).toBe(400);
  });

  it('refuses a file that is not a database without replacing anything', async () => {
    const res = await POST(
      upload({ 'content-type': 'application/octet-stream' }, 'not a database'),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect((await GET(routeRequest('/api/db/backup'))).status).toBe(200);
  });
});
