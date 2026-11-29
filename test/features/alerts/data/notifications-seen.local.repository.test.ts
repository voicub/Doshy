import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NotificationsSeenLocalRepository,
  SEEN_KEY,
} from '@/features/alerts/data/notifications-seen.local.repository';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('NotificationsSeenLocalRepository', () => {
  it('is null when the inbox was never opened', () => {
    expect(new NotificationsSeenLocalRepository().read()).toBeNull();
  });

  it('reads back what was written', () => {
    const repo = new NotificationsSeenLocalRepository();
    repo.write(['a', 'b']);
    expect(repo.read()).toEqual(['a', 'b']);
    expect(JSON.parse(store.get(SEEN_KEY) ?? 'null')).toEqual(['a', 'b']);
  });

  it('is null for garbage or JSON that is not a list, and drops non string entries', () => {
    const repo = new NotificationsSeenLocalRepository();
    store.set(SEEN_KEY, '{nope');
    expect(repo.read()).toBeNull();
    store.set(SEEN_KEY, '{"a":1}');
    expect(repo.read()).toBeNull();
    store.set(SEEN_KEY, JSON.stringify([1, 'a', null, 'b']));
    expect(repo.read()).toEqual(['a', 'b']);
  });

  it('keeps going when the storage refuses a write', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(() => new NotificationsSeenLocalRepository().write(['a'])).not.toThrow();
  });
});
