import { beforeEach, describe, expect, it } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { notesCommandProvider } from '@/features/plan-editor/application/notes-commands.utils';
import { useStore } from '@/features/plans/application/plans.store';

describe('notesCommandProvider', () => {
  beforeEach(() => useStore.getState().setView('live'));

  it('adds the notes row in its slot', () => {
    const [block] = notesCommandProvider.blocks(makePaletteContext());

    expect(block.slot).toBe(COMMAND_SLOT.notes);
    expect(block.rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:notes', 'Actions', 'Notes on the plan', 'Notes, arrows, zones to remember'],
    ]);
  });

  it('running it switches to Plan mode and picks the annotate tool', () => {
    notesCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(useStore.getState().view).toBe('plan');
    expect(useStore.getState().tool).toBe('annotate');
  });
});
