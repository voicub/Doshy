import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import { useSync } from '@/core/services/sync-status.store';
import { ModelStoreService } from '@/features/models/application/model-store.service';
import { FakeModelCache } from '@test/features/models/domain/model-cache.fake';
import { FakeModelPendingQueue } from '@test/features/models/domain/model-pending.queue.fake';
import { FakeModelServerClient } from '@test/features/models/domain/model-server.client.fake';
import { makeStoredModel } from '@test/features/models/domain/stored-model.fixture';

function setup() {
  const cache = new FakeModelCache();
  const pending = new FakeModelPendingQueue();
  const server = new FakeModelServerClient();
  return { cache, pending, server, store: new ModelStoreService(cache, pending, server) };
}

describe('ModelStoreService', () => {
  beforeEach(() => useSync.setState({ phase: 'idle', message: '' }));

  describe('put', () => {
    it('keeps the model in this browser and on the server, under the name the Data panel shows', async () => {
      const { cache, server, pending, store } = setup();
      const m = makeStoredModel();

      await store.put('m_1', m, 'Sofa');

      expect(cache.files.get('m_1')).toBe(m);
      expect(server.files.get('m_1')).toBe(m);
      expect(server.names.get('m_1')).toBe('Sofa');
      expect(pending.read()).toEqual({ put: [], del: [] });
    });

    it('keeps it here and queues the upload when the server cannot be reached', async () => {
      const { cache, server, pending, store } = setup();
      server.failNext('put', new NetError('offline'));

      await store.put('m_1', makeStoredModel());

      expect(cache.files.has('m_1')).toBe(true);
      expect(pending.read().put).toEqual(['m_1']);
      expect(useSync.getState().phase).toBe('offline');
    });

    it('fails when the server cannot be reached and this browser cannot keep the model either', async () => {
      const { cache, server, pending, store } = setup();
      cache.failNext('put', new Error('private mode'));
      server.failNext('put', new NetError('offline'));

      await expect(store.put('m_1', makeStoredModel())).rejects.toThrow(
        'The server cannot be reached and this browser cannot keep the model either.',
      );
      expect(pending.read().put).toEqual([]);
    });

    it('throws the readable refusal of the server and forgets the local copy', async () => {
      const { cache, server, store } = setup();
      server.failNext(
        'put',
        new ApiError(413, 'too_big', 'That file is too large to keep (25 MB at most).'),
      );

      await expect(store.put('m_1', makeStoredModel())).rejects.toThrow(
        'That file is too large to keep (25 MB at most).',
      );
      expect(cache.files.has('m_1')).toBe(false);
    });

    it('says only that the model could not be kept when the failure is not the server saying no', async () => {
      const { server, store } = setup();
      server.failNext('put', new TypeError('boom'));

      await expect(store.put('m_1', makeStoredModel())).rejects.toThrow(
        'The model could not be kept.',
      );
    });

    it('clears an earlier wait for the same model once the server has it', async () => {
      const { server, pending, store } = setup();
      server.failNext('put', new NetError('offline'));
      await store.put('m_1', makeStoredModel());

      await store.put('m_1', makeStoredModel());

      expect(pending.read().put).toEqual([]);
    });
  });

  describe('get', () => {
    it('answers from this browser without asking the server', async () => {
      const { cache, server, store } = setup();
      const m = makeStoredModel();
      cache.files.set('m_1', m);

      expect(await store.get('m_1')).toBe(m);
      expect(server.callsTo('get')).toHaveLength(0);
    });

    it('fetches from the server and copies the file down for next time', async () => {
      const { cache, server, store } = setup();
      const m = makeStoredModel({ ext: 'gltf' });
      server.files.set('m_1', m);

      expect(await store.get('m_1')).toBe(m);
      await vi.waitFor(() => expect(cache.files.get('m_1')).toBe(m));
    });

    it('is undefined when nobody has it, and also when the server cannot be reached', async () => {
      const { server, store } = setup();
      expect(await store.get('nope')).toBeUndefined();

      server.failNext('get', new NetError('offline'));
      expect(await store.get('nope')).toBeUndefined();
    });

    it('reads a shared plan model from its link only, never from or into this browser', async () => {
      const { cache, server, store } = setup();
      const m = makeStoredModel();
      server.guest = true;
      server.guestFiles.set('m_1', m);
      cache.files.set('m_2', makeStoredModel({}, 9));

      expect(await store.get('m_1')).toBe(m);
      expect(await store.get('m_2')).toBeUndefined();
      expect(cache.callsTo('put')).toHaveLength(0);
      expect(server.callsTo('get')).toHaveLength(0);
    });
  });

  describe('has', () => {
    it('is true for a model this browser keeps, without reading the server or the file', async () => {
      const { cache, server, store } = setup();
      cache.files.set('m_1', makeStoredModel());

      expect(await store.has('m_1')).toBe(true);
      expect(await store.has('m_2')).toBe(false);
      expect(server.callsTo('get')).toHaveLength(0);
    });

    it('is false on a guest page: a guest never keeps models', async () => {
      const { cache, server, store } = setup();
      cache.files.set('m_1', makeStoredModel());
      server.guest = true;

      expect(await store.has('m_1')).toBe(false);
    });
  });

  describe('delete', () => {
    it('removes the model here and on the server', async () => {
      const { cache, server, pending, store } = setup();
      cache.files.set('m_1', makeStoredModel());
      server.files.set('m_1', makeStoredModel());

      await store.delete('m_1');

      expect(cache.files.size + server.files.size).toBe(0);
      expect(pending.read()).toEqual({ put: [], del: [] });
    });

    it('queues the deletion when the server cannot be reached, and rethrows a refusal', async () => {
      const { cache, server, pending, store } = setup();
      cache.files.set('m_1', makeStoredModel());
      server.failNext('remove', new NetError('offline'));

      await store.delete('m_1');

      expect(cache.files.has('m_1')).toBe(false);
      expect(pending.read().del).toEqual(['m_1']);

      server.failNext('remove', new ApiError(403, 'no', 'No.'));
      await expect(store.delete('m_2')).rejects.toBeInstanceOf(ApiError);
    });
  });

  describe('retryPending', () => {
    it('sends what waited for the server and deletes what was deleted meanwhile', async () => {
      const { cache, server, pending, store } = setup();
      const m = makeStoredModel();
      cache.files.set('m_1', m);
      server.files.set('gone', makeStoredModel());
      pending.queue('put', 'm_1');
      pending.queue('del', 'gone');

      await store.retryPending();

      expect(server.files.get('m_1')).toBe(m);
      expect(server.files.has('gone')).toBe(false);
      expect(pending.read()).toEqual({ put: [], del: [] });
    });

    it('stops at the first sign the server is still away and keeps the rest waiting', async () => {
      const { cache, server, pending, store } = setup();
      cache.files.set('a', makeStoredModel());
      cache.files.set('b', makeStoredModel());
      pending.queue('put', 'a');
      pending.queue('put', 'b');
      pending.queue('del', 'c');
      server.failNext('put', new NetError('offline'));

      await store.retryPending();

      expect(pending.read()).toEqual({ put: ['a', 'b'], del: ['c'] });
      expect(server.callsTo('put')).toHaveLength(1);
    });

    it('drops an entry the server refuses, so it is not tried for ever (the model stays in this browser)', async () => {
      const { cache, server, pending, store } = setup();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      cache.files.set('a', makeStoredModel());
      pending.queue('put', 'a');
      server.failNext('put', new ApiError(413, 'too_big', 'big'));

      await store.retryPending();

      expect(pending.read().put).toEqual([]);
      expect(cache.files.has('a')).toBe(true);
      warn.mockRestore();
    });

    it('forgets an upload whose local copy is gone', async () => {
      const { pending, server, store } = setup();
      pending.queue('put', 'lost');

      await store.retryPending();

      expect(pending.read().put).toEqual([]);
      expect(server.callsTo('put')).toHaveLength(0);
    });
  });

  describe('syncModels', () => {
    it('sends the models this browser has and the server lacks, once', async () => {
      const { cache, server, store } = setup();
      const old = makeStoredModel({}, 7);
      cache.files.set('old', old);
      cache.files.set('known', makeStoredModel());
      server.files.set('known', makeStoredModel());

      await store.syncModels(['old', 'known', 'missing']);

      expect(server.files.get('old')).toBe(old);
      expect(server.callsTo('put').map((c) => c.args[0])).toEqual(['old']);
    });

    it('does nothing for no ids and stays quiet when the server cannot be reached', async () => {
      const { server, store } = setup();
      await store.syncModels([]);
      expect(server.callsTo('listIds')).toHaveLength(0);

      server.failNext('listIds', new NetError('offline'));
      await expect(store.syncModels(['a'])).resolves.toBeUndefined();
    });

    it('goes on with the next model when one is refused', async () => {
      const { cache, server, store } = setup();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      cache.files.set('a', makeStoredModel());
      cache.files.set('b', makeStoredModel());
      server.failNext('put', new ApiError(413, 'too_big', 'big'));

      await store.syncModels(['a', 'b']);

      expect([...server.files.keys()]).toEqual(['b']);
      warn.mockRestore();
    });
  });
});
