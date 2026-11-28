import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { MobileDashboardsHttpRepository } from '@/features/mobile/data/mobile-dashboards.http.repository';
import { MobileConflict } from '@/features/mobile/domain/mobile-dashboards.errors';
import { makeMobileDashboard } from '@test/features/mobile/domain/mobile-dashboard.fixture';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('MobileDashboardsHttpRepository', () => {
  const repo = new MobileDashboardsHttpRepository();
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const lastCall = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init ?? {} };
  };

  it('lists the dashboards with names and icons cleaned and a name never blank', async () => {
    fetchMock.mockResolvedValue(
      json({
        dashboards: [
          { id: 1, name: 'Phone <b>', icon: 'house', sort: 1, rev: 2, updatedAt: 5, cards: 4 },
          { id: 2, name: '', icon: 'not an icon', sort: 2, rev: 1, updatedAt: 6, cards: 0 },
        ],
      }),
    );

    const list = await repo.list();

    expect(lastCall().url).toBe('/api/db/mobile');
    expect(list.map((d) => [d.id, d.name, d.icon, d.cards])).toEqual([
      [1, 'Phone b', 'house', 4],
      [2, 'Mobile', 'house', 0],
    ]);
  });

  it('reads one dashboard through the cleaner, so a hand-edited row still draws', async () => {
    fetchMock.mockResolvedValue(json({ dashboard: { id: 5, name: 'X', rev: 3, tabs: 'broken' } }));

    const d = await repo.get(5);

    expect(lastCall().url).toBe('/api/db/mobile/5');
    expect(d).toMatchObject({ id: 5, name: 'X', rev: 3 });
    expect(d.tabs).toHaveLength(1);
  });

  it('reports a missing dashboard as an ApiError 404', async () => {
    fetchMock.mockResolvedValue(json({ error: 'gone', code: 'not_found' }, 404));
    await expect(repo.get(9)).rejects.toMatchObject({ status: 404, code: 'not_found' });
    await expect(repo.get(9)).rejects.toBeInstanceOf(ApiError);
  });

  it('posts the body to create and returns the new dashboard', async () => {
    fetchMock.mockResolvedValue(json({ dashboard: makeMobileDashboard({ id: 7, name: 'New' }) }, 201));

    const d = await repo.create({ template: 'overview', name: 'New' });

    const { url, init } = lastCall();
    expect([url, init.method, init.body]).toEqual(['/api/db/mobile', 'POST', JSON.stringify({ template: 'overview', name: 'New' })]);
    expect(d.id).toBe(7);
  });

  it('puts the patch on the base revision, and can outlive a closing page', async () => {
    fetchMock.mockResolvedValue(json({ dashboard: makeMobileDashboard({ id: 3, rev: 5 }) }));

    const saved = await repo.save(3, 4, { name: 'Phone' }, true);

    const { url, init } = lastCall();
    expect([url, init.method, init.keepalive]).toEqual(['/api/db/mobile/3', 'PUT', true]);
    expect(JSON.parse(String(init.body))).toEqual({ baseRev: 4, name: 'Phone' });
    expect(saved.rev).toBe(5);
  });

  it("throws a MobileConflict carrying the server's cleaned copy when the revision is stale", async () => {
    fetchMock.mockResolvedValue(
      json({ error: 'Someone saved', code: 'conflict', server: makeMobileDashboard({ id: 3, rev: 6, name: 'Theirs' }) }, 409),
    );

    const error = await repo.save(3, 4, { name: 'Mine' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MobileConflict);
    if (error instanceof MobileConflict) {
      expect(error.status).toBe(409);
      expect(error.current).toMatchObject({ id: 3, rev: 6, name: 'Theirs' });
    }
  });

  it('lets other save failures through unchanged: a refusal is an ApiError, a busy server a NetError', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'Columns are 1 to 4.', code: 'bad_request' }, 400));
    await expect(repo.save(3, 1, {})).rejects.toMatchObject({ status: 400, message: 'Columns are 1 to 4.' });

    fetchMock.mockResolvedValueOnce(json({ error: 'Too many changes', code: 'slow_down' }, 429));
    await expect(repo.save(3, 1, {})).rejects.toBeInstanceOf(NetError);

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(repo.save(3, 1, {})).rejects.toBeInstanceOf(NetError);
  });

  it('deletes with a confirmation and hands back the id to undo with', async () => {
    fetchMock.mockResolvedValue(json({ ok: true, undoId: 3 }));

    await expect(repo.remove(3)).resolves.toEqual({ undoId: 3 });

    const { url, init } = lastCall();
    expect([url, init.method, init.body]).toEqual(['/api/db/mobile/3', 'DELETE', JSON.stringify({ confirm: true })]);
  });

  it('undeletes and duplicates through their own addresses', async () => {
    fetchMock.mockImplementation(async () => json({ dashboard: makeMobileDashboard({ id: 3 }) }));

    await repo.undelete(3);
    expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/mobile/3/undelete', 'POST']);
    await repo.duplicate(3);
    expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/mobile/3/duplicate', 'POST']);
  });

  it('sends the new order and resolves with nothing', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));

    await expect(repo.setOrder([3, 1, 2])).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect([url, init.method, init.body]).toEqual(['/api/db/mobile/order', 'PUT', JSON.stringify({ ids: [3, 1, 2] })]);
  });
});
