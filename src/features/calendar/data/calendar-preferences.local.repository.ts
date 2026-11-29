import { injectable } from 'inversify';
import type { ICalendarPreferencesRepository } from '@/features/calendar/domain/calendar-preferences.repository.interface';
import type { CalView } from '@/features/calendar/domain/calendar.utils';

const HIDDEN_KEY = 'housey-calendar-hidden';
const VIEW_KEY = 'housey-calendar-view';
const CARD_KEY = 'housey-calendar-card';

const remember = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: it just resets next visit */
  }
};

@injectable()
export class CalendarPreferencesLocalRepository implements ICalendarPreferencesRepository {
  readHidden(): string[] {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
      return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];
    } catch {
      return [];
    }
  }

  writeHidden(ids: string[]): void {
    remember(HIDDEN_KEY, JSON.stringify(ids));
  }

  readView(): CalView {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      return v === 'week' || v === 'agenda' || v === 'month' ? v : 'month';
    } catch {
      return 'month';
    }
  }

  writeView(view: CalView): void {
    remember(VIEW_KEY, view);
  }

  readCard(): boolean | null {
    try {
      return localStorage.getItem(CARD_KEY) !== '0';
    } catch {
      return null;
    }
  }

  writeCard(on: boolean): void {
    remember(CARD_KEY, on ? '1' : '0');
  }
}
