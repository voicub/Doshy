import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { PLAN, STATES } from '@test/features/scenes/domain/scene.fixture';
import { FakeRoutinesScanService } from './routines-scan.service.fake';
import { ROUTINES_TYPES } from '@/features/routines/domain/routines.types';
import type { RoutineSuggestion } from '@/features/routines/domain/routines.utils';
import { EMPTY_PREFS, SNOOZE_MS } from '@/features/routines/domain/routines-prefs.utils';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const KEY = 'housey-routines';
const IDEA: RoutineSuggestion = {
  kind: 'routine',
  id: 'r0123abcd',
  entity: 'light.kitchen_ceiling',
  action: { verb: 'turn_off' },
  when: {
    kind: 'clock',
    time: '23:10',
    tolerance: 5,
    days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  },
  support: { n: 20, of: 21 },
  confidence: 0.9,
  strip: [],
  examples: [],
  windowDays: 21,
};

/** The database backed storage replaced by a map, with the same `bind` the real one has. */
async function load(initial: Record<string, string> = {}) {
  vi.resetModules();
  const data = new Map(Object.entries(initial));
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: () => undefined,
    }),
  }));
  const scanner = bindFake(ROUTINES_TYPES.ScanService, new FakeRoutinesScanService());
  const { useStore } = await import('@/features/plans/application/plans.store');
  useStore.setState({ plan: PLAN, states: STATES });
  const { useRoutines } = await import('@/features/routines/application/routines.store');
  const stored = () =>
    JSON.parse(data.get(KEY) ?? 'null') as {
      state: { prefs: typeof EMPTY_PREFS };
      version: number;
    } | null;
  return { data, scanner, stored, useRoutines };
}

afterEach(() => {
  resetFakes();
  vi.doUnmock('@/core/services/db/db-storage.utils');
});

describe('useRoutines scan', () => {
  it('shows scanning, then the ideas, notes and when they were found', async () => {
    const { scanner, useRoutines } = await load();
    scanner.result = { suggestions: [IDEA], scannedAt: 5_000, notes: ['a note'] };
    const release = scanner.holdNext('scan');
    const pending = useRoutines.getState().scan(true);
    expect(useRoutines.getState()).toMatchObject({ status: 'scanning', error: null });
    release();
    await pending;
    expect(useRoutines.getState()).toMatchObject({
      status: 'ready',
      suggestions: [IDEA],
      scannedAt: 5_000,
      notes: ['a note'],
    });
    expect(useRoutines.getState().prefs.scan).toEqual({ at: 5_000, found: [IDEA.id] });
    expect(useRoutines.getState().scannedFor).toContain('light.kitchen_ceiling');
    expect(scanner.callsTo('scan')[0].args[1]).toBe(true);
  });

  it('shows the plain sentence when the scan fails, and clears it by scanning again', async () => {
    const { scanner, useRoutines } = await load();
    scanner.failNext('scan', new Error('Could not read the history: offline'));
    await useRoutines.getState().scan();
    expect(useRoutines.getState()).toMatchObject({
      status: 'error',
      error: 'Could not read the history: offline',
    });
    await useRoutines.getState().scan();
    expect(useRoutines.getState()).toMatchObject({ status: 'ready', error: null });
  });

  it('keeps the answer of the newest scan when an older one finishes later', async () => {
    const { scanner, useRoutines } = await load();
    const releaseOld = scanner.holdNext('scan');
    scanner.result = { suggestions: [IDEA], scannedAt: 1, notes: ['old'] };
    const old = useRoutines.getState().scan();
    scanner.result = { suggestions: [], scannedAt: 2, notes: ['new'] };
    await useRoutines.getState().scan(true);
    releaseOld();
    await old;
    expect(useRoutines.getState()).toMatchObject({
      status: 'ready',
      scannedAt: 2,
      notes: ['new'],
      suggestions: [],
    });
  });
});

describe('useRoutines preferences', () => {
  it('starts with empty prefs when nothing is stored', async () => {
    const { useRoutines } = await load();
    expect(useRoutines.getState().prefs).toEqual(EMPTY_PREFS);
  });

  it('stores later, never and their undo, and only the prefs', async () => {
    const { stored, useRoutines } = await load();
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    useRoutines.getState().later(IDEA.id);
    expect(stored()).toEqual({
      state: {
        prefs: { dismissed: [], snoozed: { [IDEA.id]: 1_000_000 + SNOOZE_MS }, scan: null },
      },
      version: 0,
    });
    useRoutines.getState().never(IDEA.id);
    expect(stored()?.state.prefs.dismissed).toEqual([IDEA.id]);
    useRoutines.getState().bringBack(IDEA.id);
    expect(stored()?.state.prefs).toEqual({ dismissed: [], snoozed: {}, scan: null });
    useRoutines.getState().never(IDEA.id);
    useRoutines.getState().bringBackAll();
    expect(stored()?.state.prefs.dismissed).toEqual([]);
    vi.useRealTimers();
  });

  it('reads what was stored, dropping what is not a valid id', async () => {
    const saved = {
      state: {
        prefs: {
          dismissed: [IDEA.id, 'nonsense'],
          snoozed: { r00000001: 5 },
          scan: { at: 9, found: [IDEA.id] },
        },
      },
      version: 0,
    };
    const { useRoutines } = await load({ [KEY]: JSON.stringify(saved) });
    expect(useRoutines.getState().prefs).toEqual({
      dismissed: [IDEA.id],
      snoozed: { r00000001: 5 },
      scan: { at: 9, found: [IDEA.id] },
    });
  });
});
