import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { advisorCommandProvider } from '@/features/advisor/application/advisor-commands.utils';

const show = vi.hoisted(() => vi.fn());
vi.mock('@/features/advisor/application/advisor-ui.store', () => ({
  useAdvisorUi: { getState: () => ({ show }) },
}));

describe('advisorCommandProvider', () => {
  it('adds its row in its slot', () => {
    const blocks = advisorCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.advisor]);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:advisor', 'Actions', 'Advisor', 'Cost, comfort, best appliance time, solar'],
    ]);
  });

  it('running the row opens the panel', () => {
    advisorCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
