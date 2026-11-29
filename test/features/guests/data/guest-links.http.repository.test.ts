import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { GuestLinksHttpRepository } from '@/features/guests/data/guest-links.http.repository';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const LINK = { id: 'l1', label: 'Mum', createdAt: 1, expiresAt: null, expired: false, lastUsedAt: null, pin: true, live: false, location: false };

describe('GuestLinksHttpRepository', () => {
  const repo = new GuestLinksHttpRepository();
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());
  const last = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init ?? {} };
  };

  it('lists the links of one plan', async () => {
    fetchMock.mockResolvedValue(json({ links: [LINK] }));
    expect(await repo.list(7)).toEqual([LINK]);
    expect(last().url).toBe('/api/db/guest-links?dashboard=7');
  });

  it('makes a link and hands back its token', async () => {
    fetchMock.mockResolvedValue(json({ link: LINK, token: 'T'.repeat(22) }, 201));
    const input = { dashboardId: 7, label: 'Mum', pin: '4821', expires: '1d' as const, live: false, location: false };
    expect(await repo.create(input)).toEqual({ link: LINK, token: 'T'.repeat(22) });
    expect(last().init).toMatchObject({ method: 'POST', body: JSON.stringify(input), headers: { 'content-type': 'application/json' } });
  });

  it('turns a link off by its encoded id', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));
    await repo.revoke('a/b');
    expect(last().url).toBe('/api/db/guest-links/a%2Fb');
    expect(last().init).toMatchObject({ method: 'DELETE' });
  });

  it('says what the server said when it refuses', async () => {
    fetchMock.mockResolvedValue(json({ error: 'A plan can have 10 links at most.', code: 'too_many' }, 409));
    await expect(repo.list(1)).rejects.toMatchObject(new ApiError(409, 'too_many', 'A plan can have 10 links at most.'));
  });

  it('says so when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(repo.list(1)).rejects.toBeInstanceOf(NetError);
  });
});
