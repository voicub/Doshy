import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useTwinUi } from '@/features/twin-sync/application/twin-ui.store';

/** The twin in the palette: the sync from Home Assistant (its health is a registered tool). */
export const twinCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.health,
      rows: [
        actionRow(
          'twin-sync',
          'Sync plan from Home Assistant',
          () => useTwinUi.getState().show('sync'),
          'Add floors, rooms and devices from Home Assistant to the plan',
        ),
      ],
    },
  ],
};
