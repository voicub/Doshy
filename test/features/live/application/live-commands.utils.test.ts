import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';

const setView = vi.hoisted(() => vi.fn());
const setLayer = vi.hoisted(() => vi.fn());
const showHeat = vi.hoisted(() => vi.fn());
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ setView }) },
}));
vi.mock('@/features/live/application/live-layer.store', () => ({
  LIVE_LAYERS: ['none', 'power'],
  useLiveLayer: { getState: () => ({ setLayer }) },
}));
vi.mock('@/features/live/application/heatmap.store', () => ({ showHeat }));
vi.mock('@/features/live/domain/heatmap.utils', () => ({
  HEAT_METRICS: ['temp'],
  METRICS: { temp: { label: 'Temperature' } },
}));

import { liveCommandProvider } from '@/features/live/application/live-commands.utils';

describe('the live commands of the palette', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists the layers then the heat maps in the live slot', () => {
    const blocks = liveCommandProvider.blocks({} as PaletteContext);

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.live]);
    expect(blocks[0].rows.map((r) => [r.id, r.label, r.meta])).toEqual([
      ['act:layer:none', 'Live layer: none', undefined],
      ['act:layer:power', 'Live layer: power', undefined],
      ['act:heat:temp', 'Heat map: Temperature', 'Colours on the floors from your sensors'],
      ['act:heat:off', 'Heat map: Off', 'No map on the floors'],
    ]);
  });

  it('running a row goes live first, then sets the layer or the heat map', () => {
    const rows = liveCommandProvider.blocks({} as PaletteContext)[0].rows;

    rows[1].run();
    rows[2].run();
    rows[3].run();

    expect(setView).toHaveBeenCalledTimes(3);
    expect(setView).toHaveBeenCalledWith('live');
    expect(setLayer).toHaveBeenCalledWith('power');
    expect(showHeat.mock.calls).toEqual([['temp'], ['off']]);
  });
});
