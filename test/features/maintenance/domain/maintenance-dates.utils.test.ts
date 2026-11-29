import { describe, expect, it } from 'vitest';
import {
  addDays,
  addInterval,
  addMonths,
  dayOf,
  daysBetween,
  isDay,
  laterDay,
  nextMonthStart,
  parseDay,
} from '@/features/maintenance/domain/maintenance-dates.utils';

describe('parseDay and isDay', () => {
  it('reads the numbers of a real day', () => {
    expect(parseDay('2026-03-09')).toEqual({ y: 2026, m: 3, d: 9 });
  });

  it('accepts the leap day of a leap year only, and 2100 is not one', () => {
    expect(isDay('2000-02-29')).toBe(true);
    expect(isDay('2024-02-29')).toBe(true);
    expect(isDay('2100-02-29')).toBe(false);
    expect(isDay('2026-02-29')).toBe(false);
  });

  it('refuses days that have a month shorter than the number', () => {
    for (const bad of [
      '2026-04-31',
      '2026-06-31',
      '2026-09-31',
      '2026-11-31',
      '2026-00-10',
      '2026-01-00',
    ])
      expect(isDay(bad), bad).toBe(false);
  });

  it('keeps the edges of the calendar and refuses what is outside', () => {
    expect(isDay('2000-01-01')).toBe(true);
    expect(isDay('2100-12-31')).toBe(true);
    expect(isDay('1999-12-31')).toBe(false);
    expect(isDay('2101-01-01')).toBe(false);
  });
});

describe('dayOf', () => {
  it('is the local calendar date, at the very start and end of a day and of a year', () => {
    expect(dayOf(new Date(2026, 0, 1, 0, 0, 0).getTime())).toBe('2026-01-01');
    expect(dayOf(new Date(2026, 11, 31, 23, 59, 59).getTime())).toBe('2026-12-31');
    expect(dayOf(new Date(2028, 1, 29, 12).getTime())).toBe('2028-02-29');
  });
});

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('drops the fraction of a count', () => {
    expect(addDays('2026-03-10', 2.9)).toBe('2026-03-12');
    expect(addDays('2026-03-10', -2.9)).toBe('2026-03-08');
  });

  it('holds at the edges of the calendar', () => {
    expect(addDays('2000-01-01', -1)).toBe('2000-01-01');
    expect(addDays('2100-12-31', 1)).toBe('2100-12-31');
    expect(addDays('2026-03-10', 100_000)).toBe('2100-12-31');
    expect(addDays('2026-03-10', -100_000)).toBe('2000-01-01');
  });
});

describe('addMonths', () => {
  it('lands on the last day of a month that is too short', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2100-01-31', 1)).toBe('2100-02-28');
    expect(addMonths('2026-03-31', 1)).toBe('2026-04-30');
    expect(addMonths('2026-08-31', -2)).toBe('2026-06-30');
  });

  it('counts across years, forwards and backwards', () => {
    expect(addMonths('2026-01-31', 13)).toBe('2027-02-28');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(addMonths('2026-01-15', -13)).toBe('2024-12-15');
    expect(addMonths('2026-05-15', 0)).toBe('2026-05-15');
  });

  it('drops the fraction of a count', () => {
    expect(addMonths('2026-05-15', 1.9)).toBe('2026-06-15');
    expect(addMonths('2026-05-15', -1.9)).toBe('2026-04-15');
  });

  it('clamps beyond the calendar to its edge day', () => {
    expect(addMonths('2100-11-30', 3)).toBe('2100-12-31');
    expect(addMonths('2000-02-15', -3)).toBe('2000-01-01');
  });

  it('refuses a text that is not a day', () => {
    expect(() => addMonths('2026-02-30', 1)).toThrow(RangeError);
  });
});

describe('addInterval', () => {
  it('a year from a leap day is the 28th, four years is the leap day again', () => {
    expect(addInterval('2028-02-29', 1, 'year')).toBe('2029-02-28');
    expect(addInterval('2028-02-29', 4, 'year')).toBe('2032-02-29');
    expect(addInterval('2096-02-29', 4, 'year')).toBe('2100-02-28');
  });

  it('weeks are seven calendar days', () => {
    expect(addInterval('2026-12-28', 2, 'week')).toBe('2027-01-11');
  });
});

describe('daysBetween', () => {
  it('is signed and zero for the same day', () => {
    expect(daysBetween('2026-03-10', '2026-03-10')).toBe(0);
    expect(daysBetween('2026-03-10', '2026-03-11')).toBe(1);
    expect(daysBetween('2026-03-11', '2026-03-10')).toBe(-1);
  });

  it('counts the leap day', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
  });

  it('refuses a text that is not a day', () => {
    expect(() => daysBetween('2026-03-10', 'soon')).toThrow(RangeError);
    expect(() => daysBetween('2026-02-30', '2026-03-01')).toThrow(RangeError);
  });
});

describe('nextMonthStart', () => {
  it('is the first of the month, this year before it, next year from it on', () => {
    expect(nextMonthStart('2026-03-15', 4)).toBe('2026-04-01');
    expect(nextMonthStart('2026-03-15', 3)).toBe('2027-03-01');
    expect(nextMonthStart('2026-03-15', 2)).toBe('2027-02-01');
  });

  it('holds at the end of the calendar', () => {
    expect(nextMonthStart('2100-06-01', 3)).toBe('2100-12-31');
  });
});

describe('laterDay', () => {
  it('is the later one, and the first when they are the same', () => {
    expect(laterDay('2026-03-01', '2026-03-02')).toBe('2026-03-02');
    expect(laterDay('2026-03-02', '2026-03-01')).toBe('2026-03-02');
    expect(laterDay('2026-03-02', '2026-03-02')).toBe('2026-03-02');
  });
});
