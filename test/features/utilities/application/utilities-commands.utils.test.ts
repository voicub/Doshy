import { beforeEach, describe, expect, it } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { utilitiesCommandProvider } from '@/features/utilities/application/utilities-commands.utils';
import { useStore } from '@/features/plans/application/plans.store';

describe('utilitiesCommandProvider', () => {
  beforeEach(() => useStore.getState().setView('live'));

  it('adds the pipes row in its slot', () => {
    const [block] = utilitiesCommandProvider.blocks(makePaletteContext());

    expect(block.slot).toBe(COMMAND_SLOT.pipes);
    expect(block.rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      [
        'act:pipes',
        'Actions',
        'Pipes: water and gas',
        'Draw utility lines and place shut-off valves',
      ],
    ]);
  });

  it('running it switches to Plan mode and picks the pipes tool', () => {
    utilitiesCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(useStore.getState().view).toBe('plan');
    expect(useStore.getState().tool).toBe('pipes');
  });
});
