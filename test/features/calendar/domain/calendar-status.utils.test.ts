import { describe, expect, it } from 'vitest';
import { calendarAllFailed } from '@/features/calendar/domain/calendar-status.utils';

const base = { eventCount: 0, localFailed: true, haKnown: false, failedCount: 0 };

describe('calendarAllFailed', () => {
  it('is true when nothing loaded and both the dashboard calendar and Home Assistant failed', () => {
    expect(calendarAllFailed(base)).toBe(true);
    expect(calendarAllFailed({ ...base, haKnown: true, failedCount: 2 })).toBe(true);
  });

  it('is false while any source answered or any event is shown', () => {
    expect(calendarAllFailed({ ...base, localFailed: false })).toBe(false);
    expect(calendarAllFailed({ ...base, eventCount: 1 })).toBe(false);
    expect(calendarAllFailed({ ...base, haKnown: true })).toBe(false);
  });
});
