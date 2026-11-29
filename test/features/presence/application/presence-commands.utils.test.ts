import { beforeEach, describe, expect, it } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { usePeopleUi } from '@/features/presence/application/people-ui.store';
import { presenceCommandProvider } from '@/features/presence/application/presence-commands.utils';

describe('presenceCommandProvider', () => {
  beforeEach(() => usePeopleUi.getState().setOpen(false));

  it('adds the people row in its slot', () => {
    const [block] = presenceCommandProvider.blocks(makePaletteContext());

    expect(block.slot).toBe(COMMAND_SLOT.people);
    expect(block.rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      [
        'act:people',
        'Actions',
        'People: choose who shows up in the home',
        'Colours, letters, rooms',
      ],
    ]);
  });

  it('running it opens the people panel', () => {
    presenceCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(usePeopleUi.getState().open).toBe(true);
  });
});
