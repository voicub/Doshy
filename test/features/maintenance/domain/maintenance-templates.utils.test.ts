import { describe, expect, it } from 'vitest';
import { TASK_ICONS, taskOf } from '@/features/maintenance/domain/maintenance.utils';
import {
  TEMPLATES,
  everyWords,
  taskFromTemplate,
} from '@/features/maintenance/domain/maintenance-templates.utils';

describe('everyWords', () => {
  it('says "every day" for one and pluralises for more', () => {
    expect(everyWords(1, 'day')).toBe('every day');
    expect(everyWords(1, 'week')).toBe('every week');
    expect(everyWords(2, 'month')).toBe('every 2 months');
    expect(everyWords(90, 'day')).toBe('every 90 days');
    expect(everyWords(10, 'year')).toBe('every 10 years');
  });
});

describe('TEMPLATES', () => {
  it('has fourteen with their own ids and names', () => {
    expect(TEMPLATES).toHaveLength(14);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(14);
    expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(14);
  });

  it('only uses pictures a task can wear', () => {
    for (const t of TEMPLATES) expect(TASK_ICONS, t.id).toContain(t.icon);
  });

  it('says in its blurb what its interval is (the seasonal one says "every autumn")', () => {
    for (const t of TEMPLATES)
      expect(t.blurb, t.id).toBe(t.startMonth ? 'every autumn' : everyWords(t.every, t.unit));
  });
});

describe('taskFromTemplate', () => {
  it('is first due one interval from today and passes the task check', () => {
    for (const t of TEMPLATES.filter((x) => !x.startMonth)) {
      const task = taskFromTemplate(t, 'n1', '2026-01-31');
      expect(taskOf(task), t.id).toEqual(task);
    }
    const smokeTest = TEMPLATES.find((t) => t.id === 'smoke-test');
    expect(taskFromTemplate(smokeTest!, 'n1', '2026-08-31').due).toBe('2027-02-28');
  });

  it('carries the id it is given and the template fields, and no room, item or last day', () => {
    const t = TEMPLATES.find((x) => x.id === 'boiler')!;
    expect(taskFromTemplate(t, 'mine', '2026-03-10')).toEqual({
      id: 'mine',
      name: 'Service the boiler',
      icon: 'boiler',
      every: 1,
      unit: 'year',
      due: '2027-03-10',
    });
  });

  it('starts a seasonal job on the 1st of its month, this year when it is still ahead', () => {
    const gutters = TEMPLATES.find((t) => t.id === 'gutters')!;
    expect(taskFromTemplate(gutters, 'g', '2026-09-30').due).toBe('2026-10-01');
    expect(taskFromTemplate(gutters, 'g', '2026-10-01').due).toBe('2027-10-01');
  });
});
