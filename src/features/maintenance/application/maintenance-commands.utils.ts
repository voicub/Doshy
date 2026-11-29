import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { openMaintenance } from '@/features/maintenance/application/maintenance-ui.store';

/** The maintenance feature in the palette: the Maintenance panel. */
export const maintenanceCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.maintenance,
      rows: [
        actionRow(
          'maintenance',
          'Maintenance',
          () => openMaintenance(),
          'Upkeep, batteries, filters and recurring tasks',
        ),
      ],
    },
  ],
};
