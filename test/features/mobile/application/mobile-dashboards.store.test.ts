import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import type { IMobileDashboardsClient } from '@/features/mobile/domain/mobile-dashboards.http.repository.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makeMobileDashboard } from '@test/features/mobile/domain/mobile-dashboard.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const home = makeMobileDashboard({ id: 1, name: 'Home', sort: 1 });
const garage = makeMobileDashboard({ id: 2, name: 'Garage', sort: 2 });

async function load(seed = [home, garage]) {
  vi.resetModules(); // a fresh store per test
  // the fake and the errors are loaded after the reset, so they share the store's copy of dbApi (instanceof must hold)
  const { FakeMobileDashboardsClient } =
    await import('@test/features/mobile/domain/mobile-dashboards.http.repository.fake');
  const { ApiError, NetError } = await import('@/core/services/db/db-http.utils');
  const client = new FakeMobileDashboardsClient(seed);
  bindFake<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient, client);
  const storeModule = await import('@/features/mobile/application/mobile-dashboards.store');
  return { client, ApiError, NetError, ...storeModule };
}

describe('useMobile store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis); // the store schedules its saves with window.setTimeout
  });
  afterEach(() => {
    vi.useRealTimers();
    resetFakes();
  });

  describe('init', () => {
    it('loads the list in the owner order', async () => {
      const { useMobile } = await load();
      await useMobile.getState().actions.init();
      expect(useMobile.getState().list?.map((d) => d.name)).toEqual(['Home', 'Garage']);
    });

    it('keeps the list unknown and says why when the server cannot be reached', async () => {
      const { client, useMobile, NetError } = await load();
      client.failNext('list', new NetError('x'));
      await useMobile.getState().actions.init();
      expect(useMobile.getState()).toMatchObject({
        list: null,
        error: expect.stringContaining('cannot be reached'),
      });
    });
  });

  describe('open', () => {
    it('loads a dashboard as the draft', async () => {
      const { useMobile } = await load();
      expect(await useMobile.getState().actions.open(2)).toBe(true);
      expect(useMobile.getState()).toMatchObject({
        current: { id: 2, name: 'Garage' },
        status: 'idle',
        error: null,
        canUndo: false,
      });
    });

    it('says a missing dashboard does not exist, in plain words', async () => {
      const { useMobile } = await load();
      expect(await useMobile.getState().actions.open(99)).toBe(false);
      expect(useMobile.getState()).toMatchObject({
        current: null,
        error: 'That dashboard does not exist (any more).',
      });
    });

    it('says the server answered when it refused, and when it is out of reach', async () => {
      const { client, useMobile, ApiError } = await load();
      client.failNext(
        'get',
        new ApiError(403, 'forbidden', 'This request did not come from the dashboard.'),
      );
      await useMobile.getState().actions.open(1);
      expect(useMobile.getState().error).toBe('This request did not come from the dashboard.');
      client.failNext('get', new Error('boom'));
      await useMobile.getState().actions.open(1);
      expect(useMobile.getState().error).toBe('Something went wrong.');
    });
  });

  describe('edit and save', () => {
    it('shows an edit at once and saves it a moment later on top of the confirmed revision', async () => {
      const { client, useMobile, SAVE_DELAY_MS } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);

      actions.edit({ name: 'Phone', columns: 3 });
      expect(useMobile.getState()).toMatchObject({
        current: { name: 'Phone', columns: 3 },
        status: 'saving',
        canUndo: true,
      });
      expect(client.callsTo('save')).toHaveLength(0);

      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);

      expect(client.callsTo('save')).toHaveLength(1);
      expect(client.callsTo('save')[0].args.slice(0, 3)).toEqual([
        1,
        1,
        { name: 'Phone', columns: 3 },
      ]);
      expect(useMobile.getState()).toMatchObject({ status: 'saved', current: { rev: 2 } });
      expect(client.stored.find((d) => d.id === 1)).toMatchObject({
        name: 'Phone',
        columns: 3,
        rev: 2,
      });
    });

    it('sends one save for several quick edits', async () => {
      const { client, useMobile, SAVE_DELAY_MS } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);

      actions.edit({ name: 'P' });
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 100);
      actions.edit({ name: 'Ph' });
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);

      expect(client.callsTo('save')).toHaveLength(1);
      expect(client.callsTo('save')[0].args[2]).toEqual({ name: 'Ph' });
    });

    it('keeps the name as typed but never blank, and ignores an edit that changes nothing', async () => {
      const { client, useMobile, SAVE_DELAY_MS } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);

      actions.edit({ name: 'Phone ' });
      expect(useMobile.getState().current?.name).toBe('Phone ');
      actions.edit({ name: '   ' });
      expect(useMobile.getState().current?.name).toBe('Phone ');
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
      const before = client.callsTo('save').length;
      actions.edit({ columns: useMobile.getState().current?.columns });
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
      expect(client.callsTo('save')).toHaveLength(before);
    });

    it('sends what is pending now on flush, with keepalive when the page is leaving', async () => {
      const { client, useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      actions.edit({ name: 'Phone' });

      await actions.flush(true);

      expect(client.callsTo('save')[0].args[3]).toBe(true);
      expect(useMobile.getState().status).toBe('saved');
    });

    it('saves edits made while a save is on the way in a second round', async () => {
      const { client, useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      actions.edit({ name: 'One' });
      const release = client.holdNext('save');
      const first = actions.flush();
      actions.edit({ name: 'Two' });
      release();
      await first;
      await vi.advanceTimersByTimeAsync(0);

      expect(client.stored.find((d) => d.id === 1)?.name).toBe('Two');
      expect(client.callsTo('save')).toHaveLength(2);
      expect(useMobile.getState()).toMatchObject({
        status: 'saved',
        current: { name: 'Two', rev: 3 },
      });
    });

    it('keeps the draft and retries later when the server cannot be reached', async () => {
      const { client, useMobile, NetError } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      actions.edit({ name: 'Phone' });
      client.failNext('save', new NetError('offline'));

      await actions.flush();
      expect(useMobile.getState()).toMatchObject({ status: 'error', current: { name: 'Phone' } });

      await vi.advanceTimersByTimeAsync(5000);
      expect(useMobile.getState().status).toBe('saved');
      expect(client.stored.find((d) => d.id === 1)?.name).toBe('Phone');
    });

    it('stops at an error the server gave on purpose, without retrying', async () => {
      const { client, useMobile, ApiError } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      actions.edit({ name: 'Phone' });
      client.failNext('save', new ApiError(400, 'bad_request', 'Columns are 1 to 4.'));

      await actions.flush();
      await vi.advanceTimersByTimeAsync(10_000);

      expect(useMobile.getState()).toMatchObject({ status: 'error', error: 'Columns are 1 to 4.' });
      expect(client.callsTo('save')).toHaveLength(1);
    });
  });

  describe('conflict', () => {
    it("stops saving when another device saved first, and takes the server's copy on reload", async () => {
      const { client, useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      client.serverEdit(1, { name: 'Theirs' });

      actions.edit({ name: 'Mine' });
      await actions.flush();

      expect(useMobile.getState()).toMatchObject({
        status: 'conflict',
        current: { name: 'Mine' },
        conflict: { name: 'Theirs', rev: 2 },
      });
      await actions.flush();
      expect(client.callsTo('save')).toHaveLength(1);

      actions.reloadAfterConflict();
      expect(useMobile.getState()).toMatchObject({
        status: 'idle',
        conflict: null,
        error: null,
        current: { name: 'Theirs', rev: 2 },
        canUndo: false,
      });

      actions.edit({ columns: 3 });
      await actions.flush();
      expect(useMobile.getState().status).toBe('saved');
      expect(client.stored.find((d) => d.id === 1)).toMatchObject({
        name: 'Theirs',
        columns: 3,
        rev: 3,
      });
    });
  });

  describe('undo and redo', () => {
    it('steps back through edits, saves the result and can step forward again', async () => {
      const { client, useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);

      actions.edit({ columns: 3 });
      actions.edit({ view: 'both' });
      actions.undo();
      expect(useMobile.getState()).toMatchObject({
        current: { columns: 3, view: 'cards' },
        canUndo: true,
        canRedo: true,
      });
      actions.undo();
      expect(useMobile.getState()).toMatchObject({
        current: { columns: 2 },
        canUndo: false,
        canRedo: true,
      });
      actions.redo();
      expect(useMobile.getState().current?.columns).toBe(3);

      await actions.flush();
      expect(client.stored.find((d) => d.id === 1)).toMatchObject({ columns: 3, view: 'cards' });
    });

    it('does nothing with nothing to undo or redo', async () => {
      const { useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      actions.undo();
      actions.redo();
      expect(useMobile.getState()).toMatchObject({ status: 'idle', current: { columns: 2 } });
    });
  });

  describe('create', () => {
    it('creates, refreshes the list and returns the dashboard', async () => {
      const { client, useMobile } = await load();
      const made = await useMobile
        .getState()
        .actions.create({ template: 'overview', name: 'Phone' });
      expect(made?.name).toBe('Phone');
      expect(useMobile.getState().list?.map((d) => d.name)).toEqual(['Home', 'Garage', 'Phone']);
      expect(client.callsTo('save')).toHaveLength(0);
    });

    it('draws the template again with the home when given its states, keeping the linked rooms', async () => {
      const { client, useMobile } = await load();
      const made = await useMobile.getState().actions.create(
        { template: 'sensors-table', name: 'Phone' },
        {
          states: {
            'sensor.hall_temperature': {
              state: '21.5',
              attributes: { unit_of_measurement: '°C', device_class: 'temperature' },
            },
          },
          dashboards: [],
        },
      );
      expect(client.callsTo('save')).toHaveLength(1);
      const [id, baseRev, patch] = client.callsTo('save')[0].args;
      expect([id, baseRev]).toEqual([made?.id, 1]);
      expect(Object.keys(patch as object)).toEqual(['tabs']);
    });

    it('still succeeds when the second save fails: the dashboard exists and fills itself when drawn', async () => {
      const { client, useMobile } = await load();
      client.failNext('save');
      const made = await useMobile
        .getState()
        .actions.create({ template: 'lights' }, { states: {}, dashboards: [] });
      expect(made?.id).toBeGreaterThan(2);
      expect(useMobile.getState().error).toBeNull();
    });

    it('returns null and says why when it cannot create', async () => {
      const { client, useMobile, ApiError } = await load();
      client.failNext(
        'create',
        new ApiError(409, 'too_many', 'You can keep up to 24 mobile dashboards. Delete one first.'),
      );
      expect(await useMobile.getState().actions.create({})).toBeNull();
      expect(useMobile.getState().error).toContain('24 mobile dashboards');
    });
  });

  describe('remove, undelete, duplicate', () => {
    it('removes a dashboard, closes it when it is the open one and brings it back with undelete', async () => {
      const { useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.init();
      await actions.open(1);

      expect(await actions.remove(1)).toBe(1);
      expect(useMobile.getState()).toMatchObject({ current: null });
      expect(useMobile.getState().list?.map((d) => d.name)).toEqual(['Garage']);

      expect((await actions.undelete(1))?.name).toBe('Home');
      expect(useMobile.getState().list?.map((d) => d.name)).toEqual(['Garage', 'Home']);
    });

    it('keeps the open dashboard when another one is removed', async () => {
      const { useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.open(1);
      await actions.remove(2);
      expect(useMobile.getState().current?.id).toBe(1);
    });

    it('returns null and shows the error when a delete fails', async () => {
      const { client, useMobile, ApiError } = await load();
      client.failNext(
        'remove',
        new ApiError(404, 'not_found', 'That mobile dashboard does not exist (any more).'),
      );
      expect(await useMobile.getState().actions.remove(1)).toBeNull();
      expect(useMobile.getState().error).toContain('does not exist');
    });

    it('duplicates and refreshes the list', async () => {
      const { useMobile } = await load();
      const copy = await useMobile.getState().actions.duplicate(1);
      expect(copy?.name).toBe('Home copy');
      expect(useMobile.getState().list?.map((d) => d.name)).toEqual([
        'Home',
        'Garage',
        'Home copy',
      ]);
    });
  });

  describe('reorder', () => {
    it('shows the new order at once and keeps it', async () => {
      const { client, useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.init();
      const release = client.holdNext('setOrder');
      const done = actions.reorder([2, 1]);
      expect(useMobile.getState().list?.map((d) => d.id)).toEqual([2, 1]);
      release();
      await done;
      expect(client.stored.map((d) => d.id)).toEqual([2, 1]);
    });

    it("goes back to the server's order when it refuses", async () => {
      const { client, useMobile, ApiError } = await load();
      const { actions } = useMobile.getState();
      await actions.init();
      client.failNext(
        'setOrder',
        new ApiError(400, 'bad_request', 'Send the plan ids in the order to show them.'),
      );
      await actions.reorder([2, 1]);
      expect(useMobile.getState().list?.map((d) => d.id)).toEqual([1, 2]);
      expect(useMobile.getState().error).toContain('plan ids');
    });
  });

  describe('close and destroy', () => {
    it('close forgets the open dashboard but keeps the list', async () => {
      const { useMobile } = await load();
      const { actions } = useMobile.getState();
      await actions.init();
      await actions.open(1);
      actions.edit({ name: 'Phone' });
      actions.close();
      expect(useMobile.getState()).toMatchObject({ current: null, status: 'idle', canUndo: false });
      expect(useMobile.getState().list).toHaveLength(2);
    });

    it('destroy forgets everything and stops a pending save', async () => {
      const { client, useMobile, SAVE_DELAY_MS } = await load();
      const { actions } = useMobile.getState();
      await actions.init();
      await actions.open(1);
      actions.edit({ name: 'Phone' });
      actions.destroy();
      await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2);
      expect(useMobile.getState()).toMatchObject({ list: null, current: null, status: 'idle' });
      expect(client.callsTo('save')).toHaveLength(0);
    });
  });
});
