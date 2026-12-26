import { beforeEach, describe, expect, it } from 'vitest';
import { GET } from '@/app/api/models/thumb/route';
import { FakeModelSource } from '@test/features/models/data/model-source.fake';
import { CROSS_SITE, routeRequest } from '@test/app/api/route.harness';
import { bindLibrary } from './models-route.harness';

const PICTURE = 'https://static.poly.pizza/abcdef1234.webp';
const path = (u = PICTURE, source = 'polypizza') =>
  `/api/models/thumb?source=${source}&u=${encodeURIComponent(u)}`;

describe('GET /api/models/thumb', () => {
  let polypizza: FakeModelSource;
  beforeEach(() => {
    polypizza = new FakeModelSource('polypizza', true);
    polypizza.thumb = async () => ({ bytes: new Uint8Array([9, 8, 7]), mime: 'image/webp' });
    bindLibrary([polypizza, new FakeModelSource('polyhaven')]);
  });

  it('replies the picture with a private day long cache and no sniffing', async () => {
    const res = await GET(routeRequest(path()));

    expect(res.status).toBe(200);
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([9, 8, 7]);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toBe('private, max-age=86400');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toBe('sandbox');
  });

  it('never passes on a type that is not a picture', async () => {
    polypizza.thumb = async () => ({ bytes: new Uint8Array([1]), mime: 'text/html' });
    const res = await GET(routeRequest(path()));
    expect(res.status).toBe(502);
    expect(res.headers.get('content-type')).not.toContain('html');
  });

  it.each([
    ['a library without pictures to proxy', path(PICTURE, 'polyhaven')],
    ['an unknown library', path(PICTURE, 'nope')],
    ['no address', '/api/models/thumb?source=polypizza'],
  ])('refuses %s with 400', async (_n, p) => {
    const res = await GET(routeRequest(p));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('bad_request');
  });

  it('replies the failure of the library with its status', async () => {
    polypizza.thumb = async () => ({
      status: 404,
      error: { code: 'no_match', message: 'No picture.' },
    });
    expect((await GET(routeRequest(path()))).status).toBe(404);
  });

  it('refuses a request from another site with 403', async () => {
    const res = await GET(routeRequest(path(), { headers: CROSS_SITE }));
    expect(res.status).toBe(403);
  });
});
