import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarPreferencesLocalRepository } from '@/features/calendar/data/calendar-preferences.local.repository';

describe('CalendarPreferencesLocalRepository', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the settings under the keys earlier versions used', () => {
    const prefs = new CalendarPreferencesLocalRepository();
    prefs.writeHidden(['calendar.a']);
    prefs.writeView('week');
    prefs.writeCard(false);
    expect(Object.fromEntries(store)).toEqual({ 'housey-calendar-hidden': '["calendar.a"]', 'housey-calendar-view': 'week', 'housey-calendar-card': '0' });
    expect([prefs.readHidden(), prefs.readView(), prefs.readCard()]).toEqual([['calendar.a'], 'week', false]);
  });

  it('starts on the month view, nothing hidden and the card on', () => {
    const prefs = new CalendarPreferencesLocalRepository();
    expect([prefs.readHidden(), prefs.readView(), prefs.readCard()]).toEqual([[], 'month', true]);
  });

  it('ignores damaged values', () => {
    store.set('housey-calendar-hidden', '{"a":1}');
    store.set('housey-calendar-view', 'year');
    const prefs = new CalendarPreferencesLocalRepository();
    expect(prefs.readHidden()).toEqual([]);
    store.set('housey-calendar-hidden', '["a", 5, "b"]');
    expect(prefs.readHidden()).toEqual(['a', 'b']);
    expect(prefs.readView()).toBe('month');
  });

  it('forgets quietly when storage is refused (private mode)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    const prefs = new CalendarPreferencesLocalRepository();
    expect(() => prefs.writeView('agenda')).not.toThrow();
    expect([prefs.readHidden(), prefs.readView(), prefs.readCard()]).toEqual([[], 'month', null]);
  });
});
