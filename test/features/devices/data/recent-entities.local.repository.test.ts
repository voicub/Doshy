import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RECENT_ENTITIES_KEY,
  RecentEntitiesLocalRepository,
} from '@/features/devices/data/recent-entities.local.repository';
import { MAX_RECENT } from '@/features/devices/domain/entity-suggest.utils';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('RecentEntitiesLocalRepository.load', () => {
  it('is empty when nothing was stored', () => {
    expect(new RecentEntitiesLocalRepository().load()).toEqual([]);
  });

  it('is empty for garbage or for JSON that is not a list', () => {
    const repo = new RecentEntitiesLocalRepository();
    store.set(RECENT_ENTITIES_KEY, '{nope');
    expect(repo.load()).toEqual([]);
    store.set(RECENT_ENTITIES_KEY, '{"a":1}');
    expect(repo.load()).toEqual([]);
  });

  it('drops entries that are not strings and keeps at most MAX_RECENT', () => {
    const many = Array.from({ length: MAX_RECENT + 3 }, (_, i) => `light.l${i}`);
    store.set(RECENT_ENTITIES_KEY, JSON.stringify([1, null, 'light.a', {}, ...many]));
    const out = new RecentEntitiesLocalRepository().load();
    expect(out).toHaveLength(MAX_RECENT);
    expect(out.slice(0, 2)).toEqual(['light.a', 'light.l0']);
  });
});

describe('RecentEntitiesLocalRepository.remember', () => {
  it('puts the newest first without repeats', () => {
    const repo = new RecentEntitiesLocalRepository();
    repo.remember('light.a');
    repo.remember('light.b');
    repo.remember('light.a');
    expect(repo.load()).toEqual(['light.a', 'light.b']);
  });

  it('forgets the oldest past MAX_RECENT', () => {
    const repo = new RecentEntitiesLocalRepository();
    for (let i = 0; i <= MAX_RECENT; i++) repo.remember(`light.l${i}`);
    const out = repo.load();
    expect(out).toHaveLength(MAX_RECENT);
    expect(out).not.toContain('light.l0');
    expect(out[0]).toBe(`light.l${MAX_RECENT}`);
  });

  it('ignores a storage that refuses to write', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(() => new RecentEntitiesLocalRepository().remember('light.a')).not.toThrow();
  });

  it('ignores a storage that refuses to read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => undefined,
    });
    const repo = new RecentEntitiesLocalRepository();
    expect(repo.load()).toEqual([]);
    expect(() => repo.remember('light.a')).not.toThrow();
  });
});
