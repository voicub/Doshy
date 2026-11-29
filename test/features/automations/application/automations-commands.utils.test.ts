import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { automationsCommandProvider } from '@/features/automations/application/automations-commands.utils';

const show = vi.hoisted(() => vi.fn());
vi.mock('@/features/automations/application/automation-ui.store', () => ({
  useAutomationUi: { getState: () => ({ show }) },
}));

describe('automationsCommandProvider', () => {
  it('adds its row in its slot', () => {
    const blocks = automationsCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.automations]);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:automations', 'Actions', 'Automations...', 'Made by Doshy'],
    ]);
  });

  it('running the row opens the panel', () => {
    automationsCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
