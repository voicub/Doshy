'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useOccupancyUi } from './occupancy-ui.store';
import { useOccupancySettings } from './occupancy.store';

export const occupancyCommandProvider: ICommandProvider = {
  blocks: () => {
    const counts = useOccupancySettings.getState().privacy === 'counts';
    return [
      {
        slot: COMMAND_SLOT.people,
        rows: [
          actionRow(
            'occupancy',
            'People: who is where',
            () => useOccupancyUi.getState().setOpen(true),
            'Rooms, evidence, privacy',
          ),
          actionRow(
            'occupancy-privacy',
            counts ? 'People: show names again' : 'People: hide names, show counts only',
            () => useOccupancySettings.getState().setPrivacy(counts ? 'names' : 'counts'),
            'Privacy',
          ),
        ],
      },
    ];
  },
};
