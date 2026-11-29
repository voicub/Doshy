import { vi } from 'vitest';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import type { PaletteContext, PaletteHandlers } from '@/features/commands/domain/command.model';

/** Handlers that are all spies. */
export const makeHandlers = (overrides: Partial<PaletteHandlers> = {}): PaletteHandlers => ({
  onHelp: vi.fn(),
  onBrowser: vi.fn(),
  onClimate: vi.fn(),
  onDevice: vi.fn(),
  onStats: vi.fn(),
  onPlex: vi.fn(),
  onBuilding: vi.fn(),
  onSite: vi.fn(),
  onDaylight: vi.fn(),
  onTrace: vi.fn(),
  onData: vi.fn(),
  onGraphics: vi.fn(),
  onPlans: vi.fn(),
  onScenes: vi.fn(),
  ...overrides,
});

/** The palette context of an empty plan in the full list. */
export const makePaletteContext = (overrides: Partial<PaletteContext> = {}): PaletteContext => ({
  mode: 'all',
  plan: makePlan(),
  states: {},
  view: 'live',
  focusRoom: null,
  time: 'auto',
  timeMode: 'auto',
  weatherMode: 'auto',
  quality: 'auto',
  plans: null,
  activePlanId: null,
  handlers: makeHandlers(),
  narrow: vi.fn(),
  ...overrides,
});
