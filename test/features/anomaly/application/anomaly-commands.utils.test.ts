import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { anomalyCommandProvider } from '@/features/anomaly/application/anomaly-commands.utils';

const show = vi.hoisted(() => vi.fn());
vi.mock('@/features/anomaly/application/health-ui.store', () => ({
  useHealthUi: { getState: () => ({ show }) },
}));

describe('anomalyCommandProvider', () => {
  it('adds its row in its slot', () => {
    const blocks = anomalyCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.health]);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:homehealth', 'Actions', 'Home health', 'Unusual sensors, leaks, mould, batteries'],
    ]);
  });

  it('running the row opens the panel', () => {
    anomalyCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
