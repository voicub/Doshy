import { beforeEach, describe, expect, it } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { measureCommandProvider } from '@/features/measure/application/measure-commands.utils';
import { useStore } from '@/features/plans/application/plans.store';

describe('measureCommandProvider', () => {
  beforeEach(() => useStore.getState().setView('live'));

  it('adds the measure row in its slot', () => {
    const [block] = measureCommandProvider.blocks(makePaletteContext());

    expect(block.slot).toBe(COMMAND_SLOT.measure);
    expect(block.rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:measure', 'Actions', 'Measure on the plan', 'Distances, wall lengths, does it fit'],
    ]);
  });

  it('running it switches to Plan mode and picks the ruler tool', () => {
    measureCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(useStore.getState().view).toBe('plan');
    expect(useStore.getState().tool).toBe('ruler');
  });
});
