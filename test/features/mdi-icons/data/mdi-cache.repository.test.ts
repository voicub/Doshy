import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MdiCacheRepository } from '@/features/mdi-icons/data/mdi-cache.repository';
import { EMPTY_CACHE, cacheWith } from '@/features/mdi-icons/domain/mdi.utils';
import { makeMdiIcon } from '@test/features/mdi-icons/domain/mdi-icon.fixture';

const KEY = 'housey-mdi-cache';

class MemoryStorage {
  readonly data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
}

describe('MdiCacheRepository', () => {
  const repo = new MdiCacheRepository();
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
  });

  it('reads back what it wrote, in the same order', () => {
    const cache = cacheWith(cacheWith(EMPTY_CACHE, { lamp: makeMdiIcon() }), { door: makeMdiIcon({ width: 32 }) });
    repo.write(cache);
    expect(repo.read()).toEqual(cache);
    expect(repo.read().order).toEqual(['lamp', 'door']);
  });

  it('is empty when nothing was saved', () => {
    expect(repo.read()).toEqual(EMPTY_CACHE);
  });

  it('drops whatever is not a clean icon, however it got into storage', () => {
    storage.setItem(
      KEY,
      JSON.stringify({
        order: ['lamp', 'evil'],
        icons: { lamp: makeMdiIcon(), evil: makeMdiIcon({ body: '<script>alert(1)</script>' }) },
      }),
    );
    expect(Object.keys(repo.read().icons)).toEqual(['lamp']);
  });

  it('is empty for a damaged value', () => {
    storage.setItem(KEY, '{nope');
    expect(repo.read()).toEqual(EMPTY_CACHE);
  });

  it('is empty, and writes nothing, where the storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    vi.stubGlobal('localStorage', blocked);
    expect(repo.read()).toEqual(EMPTY_CACHE);
    expect(() => repo.write(cacheWith(EMPTY_CACHE, { lamp: makeMdiIcon() }))).not.toThrow();
  });
});
