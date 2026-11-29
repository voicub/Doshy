import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { maintenanceCommandProvider } from '@/features/maintenance/application/maintenance-commands.utils';

const show = vi.hoisted(() => vi.fn());
vi.mock('@/features/maintenance/application/maintenance-ui.store', () => ({
  openMaintenance: show,
}));

describe('maintenanceCommandProvider', () => {
  it('adds its row in its slot', () => {
    const blocks = maintenanceCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.maintenance]);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      [
        'act:maintenance',
        'Actions',
        'Maintenance',
        'Upkeep, batteries, filters and recurring tasks',
      ],
    ]);
  });

  it('running the row opens the panel', () => {
    maintenanceCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
