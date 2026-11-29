import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Advice } from '@/features/advisor/domain/advisor.utils';

const NOW = Date.parse('2026-11-20T12:00:00Z');

const world = vi.hoisted(() => ({ home: null as string | null, bound: [] as (() => void)[] }));

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  world.bound.length = 0;
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void world.bound.push(fn),
    }),
  }));
  vi.doMock('@/core/services/home-assistant/ha-home.utils', () => ({
    currentHome: () => world.home,
  }));
  return data;
}

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const data = stubStorage(initial);
  const { useAdvisorReminders } =
    await import('@/features/advisor/application/advisor-reminder.store');
  return { data, useAdvisorReminders };
}

const advice = (over: Partial<Advice> = {}): Advice =>
  ({
    id: 'a1',
    title: 'Run the dishwasher',
    detail: 'cheap now',
    remindAt: NOW + 60_000,
    end: NOW + 3_600_000,
    ...over,
  }) as Advice;
const saved = (reminders: unknown) => JSON.stringify({ state: { reminders }, version: 0 });
const row = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  title: 't',
  message: 'm',
  at: NOW + 1,
  expires: NOW + 10,
  delivered: false,
  ...over,
});

describe('useAdvisorReminders', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    world.home = null;
  });
  afterEach(() => vi.useRealTimers());

  it('adds a reminder for the home on screen, with the advice text', async () => {
    const { useAdvisorReminders } = await load();
    world.home = 'cabin';
    useAdvisorReminders.getState().remind(advice());
    expect(useAdvisorReminders.getState().reminders).toEqual([
      {
        id: 'a1',
        title: 'Run the dishwasher',
        message: 'cheap now',
        at: NOW + 60_000,
        expires: NOW + 3_600_000,
        delivered: false,
        home: 'cabin',
      },
    ]);
  });

  it('ignores advice that has no reminder time', async () => {
    const { useAdvisorReminders } = await load();
    useAdvisorReminders.getState().remind(advice({ remindAt: null }));
    expect(useAdvisorReminders.getState().reminders).toEqual([]);
  });

  it('replaces the reminder of the same advice and home but keeps the same advice of another home', async () => {
    const { useAdvisorReminders } = await load();
    useAdvisorReminders.getState().remind(advice({ title: 'first' }));
    world.home = 'cabin';
    useAdvisorReminders.getState().remind(advice({ title: 'cabin' }));
    world.home = null;
    useAdvisorReminders.getState().remind(advice({ title: 'second' }));
    expect(useAdvisorReminders.getState().reminders.map((r) => [r.home, r.title])).toEqual([
      ['cabin', 'cabin'],
      [null, 'second'],
    ]);
  });

  it('drops expired reminders and keeps at most 40', async () => {
    const { useAdvisorReminders } = await load();
    useAdvisorReminders.setState({
      reminders: [
        { ...row({ id: 'old', expires: NOW - 1 }), home: null },
        ...Array.from({ length: 45 }, (_, i) => ({ ...row({ id: `r${i}` }), home: null })),
      ],
    });
    useAdvisorReminders.getState().remind(advice());
    const { reminders } = useAdvisorReminders.getState();
    expect(reminders).toHaveLength(40);
    expect(reminders.some((r) => r.id === 'old')).toBe(false);
    expect(reminders.at(-1)?.id).toBe('a1');
  });

  it('marks delivered only the listed reminders of the home on screen', async () => {
    const { useAdvisorReminders } = await load();
    useAdvisorReminders.setState({
      reminders: [
        { ...row({ id: 'a' }), home: null },
        { ...row({ id: 'b' }), home: null },
        { ...row({ id: 'a' }), home: 'cabin' },
      ],
    });
    useAdvisorReminders.getState().delivered(['a']);
    expect(
      useAdvisorReminders.getState().reminders.map((r) => [r.id, r.home, r.delivered]),
    ).toEqual([
      ['a', null, true],
      ['b', null, false],
      ['a', 'cabin', false],
    ]);
  });

  it('stores only the reminders under the name saved homes already use', async () => {
    const { data, useAdvisorReminders } = await load();
    useAdvisorReminders.getState().remind(advice());
    const stored = JSON.parse(data.get('housey-advisor-reminders') ?? '{}');
    expect(Object.keys(stored.state)).toEqual(['reminders']);
    expect(stored.state.reminders[0]).toMatchObject({ id: 'a1', home: null });
  });

  it('loads stored reminders, dropping malformed rows and defaulting the home to the main one', async () => {
    const { useAdvisorReminders } = await load({
      'housey-advisor-reminders': saved([
        row({ id: 'ok' }),
        row({ id: 'cabin', home: 'cabin' }),
        { id: 5 },
        row({ id: 'late', expires: 0 }),
        'x',
      ]),
    });
    await useAdvisorReminders.persist.rehydrate();
    expect(useAdvisorReminders.getState().reminders.map((r) => [r.id, r.home])).toEqual([
      ['ok', null],
      ['cabin', 'cabin'],
    ]);
  });

  it('rehydrates when the storage says the server copy arrived', async () => {
    const { useAdvisorReminders } = await load();
    expect(world.bound).toHaveLength(1);
    expect(useAdvisorReminders.getState().reminders).toEqual([]);
  });
});
