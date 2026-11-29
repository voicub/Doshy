import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { gardenCommandProvider } from '@/features/garden/application/garden-commands.utils';
import { useLinesUi } from '@/features/garden/application/lines-ui.store';
import { useStore } from '@/features/plans/application/plans.store';

describe('gardenCommandProvider', () => {
  beforeEach(() => useStore.getState().setView('live'));

  const rows = () => {
    const [block] = gardenCommandProvider.blocks(makePaletteContext());
    return { block, rows: block.rows };
  };

  it('adds the four lines rows in their slot', () => {
    const { block, rows: list } = rows();

    expect(block.slot).toBe(COMMAND_SLOT.gardenLines);
    expect(list.map((r) => [r.id, r.label, r.meta])).toEqual([
      ['act:lines:road', 'Garden lines: road', 'Draw a road on the plan'],
      ['act:lines:walkway', 'Garden lines: walkway', 'Draw a footpath on the plan'],
      ['act:lines:fence', 'Garden lines: fence', 'Draw a fence on the plan'],
      ['act:lines:lights', 'Garden lines: street lights', 'Lamps along a line'],
    ]);
  });

  it('running a row opens the lines tool in Plan mode and picks its kind', () => {
    const ui = useLinesUi.getState();
    const pickPath = vi.spyOn(ui, 'pickPath');
    const pickFence = vi.spyOn(ui, 'pickFence');
    const pickLight = vi.spyOn(ui, 'pickLight');
    const [road, walkway, fence, lights] = rows().rows;

    road.run();
    expect(useStore.getState().view).toBe('plan');
    expect(useStore.getState().tool).toBe('lines');
    walkway.run();
    fence.run();
    lights.run();

    expect(pickPath.mock.calls).toEqual([['road_asphalt'], ['walk_paved']]);
    expect(pickFence).toHaveBeenCalledWith('fence_picket');
    expect(pickLight).toHaveBeenCalledWith('light_street');
  });
});
