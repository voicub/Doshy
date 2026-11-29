import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';

const setView = vi.hoisted(() => vi.fn());
const set = vi.hoisted(() => vi.fn());
const openSetup = vi.hoisted(() => vi.fn());
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ setView }) },
}));
vi.mock('@/features/energy/application/energy-ui.store', () => ({
  useEnergyUi: { getState: () => ({ set, openSetup }) },
}));

import { energyCommandProvider } from '@/features/energy/application/energy-commands.utils';

const rows = (view: string) => energyCommandProvider.blocks({ view } as PaletteContext)[0].rows;

describe('the energy commands of the palette', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('has the open and the sources rows in the energy slot', () => {
    const [block] = energyCommandProvider.blocks({ view: 'live' } as PaletteContext);

    expect(block.slot).toBe(COMMAND_SLOT.energy);
    expect(block.rows.map((r) => [r.id, r.label, r.meta])).toEqual([
      ['act:energy', 'Energy: open', 'N'],
      ['act:energy-sources', 'Energy sources...', 'Solar, grid, battery, car charger, price'],
    ]);
  });

  it('in Live mode opens the panel at once', () => {
    rows('live')[0].run();
    rows('live')[1].run();

    expect(setView).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith(true);
    expect(openSetup).toHaveBeenCalledTimes(1);
  });

  it('from another mode goes live and opens the panel once the change has settled', () => {
    rows('plan')[1].run();

    expect(setView).toHaveBeenCalledWith('live');
    expect(openSetup).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(openSetup).toHaveBeenCalledTimes(1);
  });
});
