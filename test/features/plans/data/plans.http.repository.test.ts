import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ConflictError, NetError } from '@/core/services/db/db-http.utils';
import { PlansHttpRepository } from '@/features/plans/data/plans.http.repository';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

describe('PlansHttpRepository', () => {
  const repo = new PlansHttpRepository();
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
  const bodyOf = () => JSON.parse(String(lastCall().init.body));
  const headerOf = (name: string) => new Headers(lastCall().init.headers).get(name);

  describe('settings', () => {
    it('reads the settings rows', async () => {
      fetchMock.mockResolvedValue(json({ settings: { 'housey-plan.1': { value: { a: 1 }, updatedAt: 5 } } }));

      await expect(repo.fetchSettings()).resolves.toEqual({
        'housey-plan.1': { value: { a: 1 }, updatedAt: 5 },
      });
      expect(lastCall().url).toBe('/api/db/settings');
    });

    it('puts the rows under `settings`, and can outlive a closing page', async () => {
      fetchMock.mockResolvedValue(json({ ok: true }));

      await expect(repo.saveSettings({ 'housey-plan.1': { time: 'dusk' } }, true)).resolves.toBeUndefined();

      const { url, init } = lastCall();
      expect([url, init.method, init.keepalive]).toEqual(['/api/db/settings', 'PUT', true]);
      expect(bodyOf()).toEqual({ settings: { 'housey-plan.1': { time: 'dusk' } } });
    });
  });

  describe('the working plan', () => {
    const reply = { rev: 3, updatedAt: 9, format: 15, plan: { walls: [] } };

    it('reads plan 3 without a since query when no revision is known', async () => {
      fetchMock.mockResolvedValue(json(reply));

      await expect(repo.fetchPlan(3)).resolves.toEqual(reply);
      expect(lastCall().url).toBe('/api/db/dashboards/3/plan');
    });

    it('asks only for a change since the known revision, and hands back the unchanged answer', async () => {
      fetchMock.mockImplementation(async () => json({ rev: 3, unchanged: true }));

      await expect(repo.fetchPlan(3, 3)).resolves.toEqual({ rev: 3, unchanged: true });
      expect(lastCall().url).toBe('/api/db/dashboards/3/plan?since=3');
      await repo.fetchPlan(3, 0);
      expect(lastCall().url).toBe('/api/db/dashboards/3/plan?since=0');
    });

    it('puts the plan on its base revision and can outlive a closing page', async () => {
      fetchMock.mockResolvedValue(json({ rev: 4, updatedAt: 10, changed: true }));

      const saved = await repo.savePlan(3, { plan: { walls: [] }, baseRev: 3, format: 15 }, true);

      const { url, init } = lastCall();
      expect([url, init.method, init.keepalive]).toEqual(['/api/db/dashboards/3/plan', 'PUT', true]);
      expect(bodyOf()).toEqual({ plan: { walls: [] }, baseRev: 3, format: 15 });
      expect(saved).toEqual({ rev: 4, updatedAt: 10, changed: true });
    });

    it('sends overwrite when the save replaces the server plan on purpose', async () => {
      fetchMock.mockResolvedValue(json({ rev: 5, updatedAt: 11, changed: true }));

      await repo.savePlan(3, { plan: {}, baseRev: 4, format: 15, overwrite: true });

      expect(bodyOf()).toMatchObject({ baseRev: 4, overwrite: true });
    });

    it('turns a stale base revision into a ConflictError carrying the server copy', async () => {
      const server = { rev: 6, updatedAt: 12, format: 15, plan: { walls: [{ id: 'theirs' }] } };
      fetchMock.mockResolvedValue(json({ error: 'Someone saved', code: 'conflict', server }, 409));

      const error = await repo.savePlan(3, { plan: {}, baseRev: 4, format: 15 }).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ConflictError);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 409, code: 'conflict', server });
    });

    it('has no server copy in the conflict when the reply does not carry one', async () => {
      fetchMock.mockResolvedValue(json({ error: 'Someone saved', code: 'conflict' }, 409));

      await expect(repo.savePlan(3, { plan: {}, baseRev: 4, format: 15 })).rejects.toMatchObject({
        server: null,
      });
    });
  });

  describe('versions', () => {
    it('lists the versions of a plan', async () => {
      fetchMock.mockResolvedValue(json({ versions: [{ id: 2, label: 'Saved version' }] }));

      await expect(repo.fetchVersions(3)).resolves.toEqual([{ id: 2, label: 'Saved version' }]);
      expect(lastCall().url).toBe('/api/db/dashboards/3/versions');
    });

    it('saves the working plan as a version with an empty label unless one is given', async () => {
      fetchMock.mockImplementation(async () => json({ version: { id: 2 } }));

      await expect(repo.saveVersion(3)).resolves.toEqual({ id: 2 });
      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/3/versions', 'POST']);
      expect(bodyOf()).toEqual({ label: '' });
      await repo.saveVersion(3, 'Before the move');
      expect(bodyOf()).toEqual({ label: 'Before the move' });
    });

    it('keeps another plan as the version when one is passed', async () => {
      fetchMock.mockResolvedValue(json({ version: { id: 2 } }));

      await repo.saveVersion(3, 'This device', { plan: { walls: [] }, format: 14 });

      expect(bodyOf()).toEqual({ label: 'This device', plan: { walls: [] }, format: 14 });
    });

    it('restores a version and returns the new working plan', async () => {
      const restored = { rev: 7, updatedAt: 20, format: 15, plan: { walls: [] } };
      fetchMock.mockResolvedValue(json(restored));

      await expect(repo.restoreVersion(3, 2)).resolves.toEqual(restored);

      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/3/restore', 'POST']);
      expect(bodyOf()).toEqual({ id: 2 });
    });
  });

  describe('the plan list', () => {
    const list = { defaultId: 1, dashboards: [{ id: 1, name: 'Home' }] };

    it('reads the list with the ETag the server gave it', async () => {
      fetchMock.mockResolvedValue(json(list, 200, { etag: 'W/"7"' }));

      await expect(repo.fetchDashboards()).resolves.toEqual({ list, etag: 'W/"7"' });
      expect(lastCall().url).toBe('/api/db/dashboards');
    });

    it('has a null ETag when the server sent none', async () => {
      fetchMock.mockResolvedValue(json(list));

      await expect(repo.fetchDashboards()).resolves.toEqual({ list, etag: null });
    });

    it('hands the ETag back and treats a 304 as nothing changed', async () => {
      fetchMock.mockResolvedValue(new Response(null, { status: 304 }));

      await expect(repo.fetchDashboardsIfChanged('W/"7"')).resolves.toBeNull();
      expect(headerOf('if-none-match')).toBe('W/"7"');
    });

    it('returns the new list and ETag when it changed', async () => {
      fetchMock.mockResolvedValue(json(list, 200, { etag: 'W/"8"' }));

      await expect(repo.fetchDashboardsIfChanged('W/"7"')).resolves.toEqual({ list, etag: 'W/"8"' });
    });

    it('sends no condition when there is no ETag yet', async () => {
      fetchMock.mockResolvedValue(json(list, 200, { etag: 'W/"1"' }));

      await repo.fetchDashboardsIfChanged(null);

      expect(headerOf('if-none-match')).toBeNull();
    });

    it('says the server stopped answering when the list cannot be read in time', async () => {
      const slow = Object.assign(new Response('{}', { status: 200 }), {
        json: () => Promise.reject(new DOMException('timed out', 'TimeoutError')),
      });
      fetchMock.mockResolvedValue(slow);

      await expect(repo.fetchDashboards()).rejects.toBeInstanceOf(NetError);
    });
  });

  describe('changing plans', () => {
    it('posts the body to create a plan and returns the new one', async () => {
      fetchMock.mockResolvedValue(json({ dashboard: { id: 4, name: 'Garden' } }, 201));

      const made = await repo.createDashboard({ name: 'Garden', plan: { walls: [] }, format: 15, haConnection: null });

      const { url, init } = lastCall();
      expect([url, init.method]).toEqual(['/api/db/dashboards', 'POST']);
      expect(bodyOf()).toEqual({ name: 'Garden', plan: { walls: [] }, format: 15, haConnection: null });
      expect(made).toEqual({ id: 4, name: 'Garden' });
    });

    it('patches the identity of one plan', async () => {
      fetchMock.mockResolvedValue(json({ dashboard: { id: 4, name: 'Yard' } }));

      await expect(repo.patchDashboard(4, { name: 'Yard' })).resolves.toEqual({ id: 4, name: 'Yard' });

      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/4', 'PATCH']);
      expect(bodyOf()).toEqual({ name: 'Yard' });
    });

    it('deletes, undeletes, makes default and orders through their own addresses', async () => {
      fetchMock.mockImplementation(async () => json({ ok: true, dashboard: { id: 4 } }));

      await expect(repo.deleteDashboard(4)).resolves.toBeUndefined();
      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/4', 'DELETE']);

      await expect(repo.undeleteDashboard(4)).resolves.toEqual({ id: 4 });
      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/4/undelete', 'POST']);

      await expect(repo.setDefaultDashboard(4)).resolves.toBeUndefined();
      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/default', 'PUT']);
      expect(bodyOf()).toEqual({ id: 4 });

      await expect(repo.setDashboardOrder([3, 1, 2])).resolves.toBeUndefined();
      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/dashboards/order', 'PUT']);
      expect(bodyOf()).toEqual({ ids: [3, 1, 2] });
    });

    it('reports the home plan and the last plan as refusals the caller can tell apart', async () => {
      fetchMock.mockResolvedValueOnce(json({ error: 'This is the home plan.', code: 'is_default' }, 409));
      await expect(repo.deleteDashboard(1)).rejects.toMatchObject({ status: 409, code: 'is_default' });

      fetchMock.mockResolvedValueOnce(json({ error: 'You need at least one plan.', code: 'last_plan' }, 409));
      const error = await repo.deleteDashboard(1).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).not.toBeInstanceOf(ConflictError);
      expect(error).toMatchObject({ code: 'last_plan', message: 'You need at least one plan.' });
    });
  });

  describe('thumbnails', () => {
    it('puts the image as WebP and returns the new thumbnail revision', async () => {
      const webp = new Blob(['RIFFxxxxWEBP'], { type: 'image/webp' });
      fetchMock.mockResolvedValue(json({ thumbRev: 3 }));

      await expect(repo.putThumb(4, webp)).resolves.toBe(3);

      const { url, init } = lastCall();
      expect([url, init.method, init.body]).toEqual(['/api/db/dashboards/4/thumb', 'PUT', webp]);
      expect(headerOf('content-type')).toBe('image/webp');
    });

    it('lets a too large thumbnail through as a refusal', async () => {
      fetchMock.mockResolvedValue(json({ error: 'Too large', code: 'too_big' }, 413));

      await expect(repo.putThumb(4, new Blob(['x']))).rejects.toMatchObject({ status: 413, code: 'too_big' });
    });
  });

  describe('resources', () => {
    it('lists the pieces with their JSON inline', async () => {
      const answer = { resources: [{ id: 'sofa' }], totals: { count: 1, bytes: 2, limit: 3 } };
      fetchMock.mockResolvedValue(json(answer));

      await expect(repo.fetchResources('piece', true)).resolves.toEqual(answer);
      expect(lastCall().url).toBe('/api/db/resources?kind=piece&inline=1');
    });

    it('uploads a piece as the given mime type with its name in the query', async () => {
      fetchMock.mockResolvedValue(json({ resource: { id: 'sofa', deduped: false } }));

      const made = await repo.putResource({ id: 'sofa', kind: 'piece', mime: 'application/json', name: 'My sofa' }, '{"kind":"sofa"}', true);

      const { url, init } = lastCall();
      expect(new URL(url, 'http://x').searchParams.get('name')).toBe('My sofa');
      expect(new URL(url, 'http://x').searchParams.get('id')).toBe('sofa');
      expect([init.method, init.body, init.keepalive]).toEqual(['POST', '{"kind":"sofa"}', true]);
      expect(headerOf('content-type')).toBe('application/json');
      expect(made).toEqual({ id: 'sofa', deduped: false });
    });

    it('deletes a resource by its encoded id', async () => {
      fetchMock.mockResolvedValue(json({ ok: true }));

      await repo.deleteResource('a b/c');

      expect([lastCall().url, lastCall().init.method]).toEqual(['/api/db/resources/a%20b%2Fc', 'DELETE']);
    });

    it('counts deleting a resource that is already gone as done, but not other failures', async () => {
      fetchMock.mockResolvedValueOnce(json({ error: 'gone', code: 'not_found' }, 404));
      await expect(repo.deleteResource('sofa')).resolves.toBeUndefined();

      fetchMock.mockResolvedValueOnce(json({ error: 'nope', code: 'forbidden' }, 403));
      await expect(repo.deleteResource('sofa')).rejects.toMatchObject({ status: 403 });

      fetchMock.mockResolvedValueOnce(json({ error: 'boom' }, 500));
      await expect(repo.deleteResource('sofa')).rejects.toBeInstanceOf(NetError);
    });
  });

  describe('errors', () => {
    it.each([500, 502, 503, 429, 408])('reads a %i as a NetError, worth trying again later', async (status) => {
      fetchMock.mockResolvedValue(json({ error: 'busy' }, status));

      await expect(repo.fetchDashboards()).rejects.toBeInstanceOf(NetError);
    });

    it('reads a refusal as an ApiError with the status, the code and the message of the server', async () => {
      fetchMock.mockResolvedValue(json({ error: 'That plan does not exist (any more).', code: 'not_found' }, 404));

      const error = await repo.fetchPlan(9).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 404, code: 'not_found', message: 'That plan does not exist (any more).' });
    });

    it('still gives an ApiError when the refusal has no readable body', async () => {
      fetchMock.mockResolvedValue(new Response('<html>', { status: 418 }));

      await expect(repo.fetchPlan(9)).rejects.toMatchObject({
        status: 418,
        code: 'error',
        message: 'The server answered 418.',
      });
    });

    it('reads a network failure as a NetError', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await expect(repo.fetchPlan(9)).rejects.toBeInstanceOf(NetError);
    });

    it('reads an answer the offline worker served from its cache as a NetError', async () => {
      fetchMock.mockResolvedValue(json({ settings: {} }, 200, { 'x-doshy-cache': 'stale' }));

      await expect(repo.fetchSettings()).rejects.toBeInstanceOf(NetError);
    });

    it('asks every time, never from the browser cache', async () => {
      fetchMock.mockResolvedValue(json({ settings: {} }));

      await repo.fetchSettings();

      expect(lastCall().init.cache).toBe('no-store');
    });
  });
});
