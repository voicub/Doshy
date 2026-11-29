import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { routinesCommandProvider } from '@/features/routines/application/routines-commands.utils';

const show = vi.hoisted(() => vi.fn());
vi.mock('@/features/routines/application/routines-ui.store', () => ({
  useRoutinesUi: { getState: () => ({ show }) },
}));

describe('routinesCommandProvider', () => {
  it('adds its row in its slot', () => {
    const blocks = routinesCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.routines]);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:routines', 'Actions', 'Find routines...', "From your home's own history"],
    ]);
  });

  it('running the row opens the panel', () => {
    routinesCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
