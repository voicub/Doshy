import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelPendingLocalStorageRepository } from '@/features/models/data/model-pending.local-storage.repository';

const KEY = 'housey-db-pending';

class MemoryStorage {
  readonly items = new Map<string, string>();
  full = false;
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.full) throw new Error('quota');
    this.items.set(key, value);
  }
}

describe('ModelPendingLocalStorageRepository', () => {
  const storage = new MemoryStorage();
  const queue = new ModelPendingLocalStorageRepository();

  beforeEach(() => {
    storage.items.clear();
    storage.full = false;
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts empty', () => {
    expect(queue.read()).toEqual({ put: [], del: [] });
  });

  it('keeps what waits, in order, and survives a new instance (a reload)', () => {
    queue.queue('put', 'a');
    queue.queue('put', 'b');
    queue.queue('del', 'c');

    expect(new ModelPendingLocalStorageRepository().read()).toEqual({ put: ['a', 'b'], del: ['c'] });
  });

  it('lets the last word win: a model queued for deletion is no longer queued for upload', () => {
    queue.queue('put', 'a');
    queue.queue('del', 'a');
    expect(queue.read()).toEqual({ put: [], del: ['a'] });

    queue.queue('put', 'a');
    expect(queue.read()).toEqual({ put: ['a'], del: [] });
  });

  it('forgets a model once the server has settled it', () => {
    queue.queue('put', 'a');
    queue.queue('del', 'b');

    queue.settle('a');
    queue.settle('b');

    expect(queue.read()).toEqual({ put: [], del: [] });
  });

  it('reads damaged or foreign data as nothing waiting and keeps only the text entries of a good one', () => {
    storage.items.set(KEY, '{not json');
    expect(queue.read()).toEqual({ put: [], del: [] });

    storage.items.set(KEY, JSON.stringify({ put: 'a', del: [] }));
    expect(queue.read()).toEqual({ put: [], del: [] });

    storage.items.set(KEY, JSON.stringify({ put: ['a', 5, null], del: [{}, 'b'] }));
    expect(queue.read()).toEqual({ put: ['a'], del: ['b'] });
  });

  it('does not fail when the storage is full or blocked', () => {
    storage.full = true;
    expect(() => queue.queue('put', 'a')).not.toThrow();
    expect(queue.read()).toEqual({ put: [], del: [] });
  });
});
