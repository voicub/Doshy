import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MaintenanceReminderLocalRepository,
  reminderKey,
} from '@/features/maintenance/data/maintenance-reminder.local.repository';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('reminderKey', () => {
  it('is the key the reminder has always used, one per plan', () => {
    expect(reminderKey(7)).toBe('housey-maintenance-reminded.7');
  });
});

describe('MaintenanceReminderLocalRepository.read', () => {
  it('is empty when nothing was stored', () => {
    expect(new MaintenanceReminderLocalRepository().read(1)).toEqual({ ids: [] });
  });

  it('reads the day and the ids that were written', () => {
    store.set(reminderKey(1), JSON.stringify({ day: '2026-03-10', ids: ['a', 'b'] }));
    expect(new MaintenanceReminderLocalRepository().read(1)).toEqual({ day: '2026-03-10', ids: ['a', 'b'] });
  });

  it('keeps plans apart', () => {
    store.set(reminderKey(1), JSON.stringify({ day: '2026-03-10', ids: ['a'] }));
    expect(new MaintenanceReminderLocalRepository().read(2)).toEqual({ ids: [] });
  });

  it('is empty for text that is not JSON', () => {
    store.set(reminderKey(1), '{nope');
    expect(new MaintenanceReminderLocalRepository().read(1)).toEqual({ ids: [] });
  });

  it('is empty for JSON that is not a record with a list of ids', () => {
    const repo = new MaintenanceReminderLocalRepository();
    for (const raw of ['null', '[]', '"x"', '5', '{"day":"2026-03-10"}', '{"ids":"a"}']) {
      store.set(reminderKey(1), raw);
      expect(repo.read(1), raw).toEqual({ ids: [] });
    }
  });

  it('drops ids that are not text and a day that is not a day, keeping the rest', () => {
    store.set(reminderKey(1), JSON.stringify({ day: '2026-02-30', ids: ['a', 3, null, 'b'] }));
    expect(new MaintenanceReminderLocalRepository().read(1)).toEqual({ day: undefined, ids: ['a', 'b'] });
  });

  it('is empty when storage refuses to read', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => undefined,
    });
    expect(new MaintenanceReminderLocalRepository().read(1)).toEqual({ ids: [] });
  });
});

describe('MaintenanceReminderLocalRepository.write', () => {
  it('stores JSON under the plan key that read gives back', () => {
    const repo = new MaintenanceReminderLocalRepository();
    repo.write(3, { day: '2026-03-10', ids: ['a'] });
    expect(JSON.parse(store.get('housey-maintenance-reminded.3') ?? 'null')).toEqual({ day: '2026-03-10', ids: ['a'] });
    expect(repo.read(3)).toEqual({ day: '2026-03-10', ids: ['a'] });
  });

  it('writes a memory with no day', () => {
    const repo = new MaintenanceReminderLocalRepository();
    repo.write(3, { ids: [] });
    expect(repo.read(3)).toEqual({ ids: [] });
  });

  it('ignores a storage that refuses to write', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(() => new MaintenanceReminderLocalRepository().write(1, { ids: ['a'] })).not.toThrow();
  });
});
